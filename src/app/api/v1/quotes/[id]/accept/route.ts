import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { enqueue } from '@/lib/workflow/engine'
import { nextNumber } from '@/lib/domain/numbers'
import { audit } from '@/lib/audit'
import { Prisma } from '@prisma/client'

/**
 * POST /api/v1/quotes/:id/accept — customer accepts a priced quote.
 * Atomically converts the quote into a BOOKED shipment (the heart of the
 * quote-to-booking lifecycle), with audit trail and notifications.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('CUSTOMER')
    const { id } = await params

    const quote = await db.quote.findUnique({ where: { id } })
    if (!quote) throw ApiError.notFound('Quote not found')
    if (quote.customerId !== user.customerId) throw ApiError.forbidden()
    if (quote.status !== 'QUOTED') throw ApiError.conflict(`Quote is ${quote.status} — only priced quotes can be accepted`)
    if (quote.quotedRate === null) throw ApiError.conflict('Quote has no issued rate')
    if (quote.validUntil && quote.validUntil < new Date()) {
      throw ApiError.unprocessable('Quote offer has expired — request a re-quote')
    }

    const shipmentNumber = await nextNumber('LB')

    const result = await db.$transaction(async (tx) => {
      // Optimistic lock: only transition while still QUOTED.
      const locked = await tx.quote.updateMany({
        where: { id: quote.id, status: 'QUOTED' },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      })
      if (locked.count === 0) throw ApiError.conflict('Quote was already processed')

      const shipment = await tx.shipment.create({
        data: {
          number: shipmentNumber,
          quoteId: quote.id,
          customerId: quote.customerId,
          status: 'BOOKED',
          origin: quote.origin,
          destination: quote.destination,
          equipmentType: quote.equipmentType,
          commodity: quote.commodity,
          weightLbs: quote.weightLbs,
          pickupDate: quote.pickupDate,
          deliveryDate: quote.deliveryDate,
          customerRate: quote.quotedRate as Prisma.Decimal,
          carrierRate: quote.costRate as Prisma.Decimal | undefined,
        },
      })

      await tx.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          type: 'CREATED',
          description: `Booking confirmed from quote ${quote.number}`,
          actorId: user.sub,
          actorRole: user.role,
        },
      })

      await tx.quote.update({ where: { id: quote.id }, data: { convertedShipmentId: shipment.id } })

      return shipment
    })

    const adminUsers = await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })
    for (const admin of adminUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: admin.id,
          title: `New booking ${result.number}`,
          body: `${quote.number} converted to booking — ${quote.commodity}, ${quote.weightLbs ?? '—'} lbs.`,
          level: 'SUCCESS',
          metadata: { shipmentId: result.id },
        },
        idempotencyKey: `booking-admin:${result.id}:${admin.id}`,
      })
    }
    const customerUsers = await db.user.findMany({
      where: { customerId: quote.customerId, isActive: true },
      select: { id: true },
    })
    for (const cu of customerUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: cu.id,
          title: `Booking ${result.number} confirmed`,
          body: 'Your shipment is booked. Track its lifecycle from your shipments page.',
          level: 'SUCCESS',
          metadata: { shipmentId: result.id },
        },
        idempotencyKey: `booking-customer:${result.id}:${cu.id}`,
      })
    }

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'quote.accept',
      entityType: 'Quote',
      entityId: quote.id,
      metadata: { shipmentId: result.id, shipmentNumber: result.number },
    })

    return ok({ shipmentId: result.id, shipmentNumber: result.number, status: result.status }, undefined, 201)
  } catch (error) {
    return fail(error)
  }
}
