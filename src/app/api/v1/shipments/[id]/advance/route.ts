import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { shipmentAdvanceSchema } from '@/lib/domain/schemas'
import { canTransition, EVENT_DESCRIPTIONS } from '@/lib/domain/lifecycle'
import { accrueSettlement } from '@/lib/domain/settlements'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'
import type { Prisma } from '@prisma/client'

/**
 * POST /api/v1/shipments/:id/advance — validated lifecycle transition.
 * The state machine rejects illegal jumps; every accepted transition is
 * recorded as an immutable ShipmentEvent and fans out notifications.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('ADMIN')
    const { id } = await params
    const body = shipmentAdvanceSchema.parse(await req.json())

    const shipment = await db.shipment.findUnique({ where: { id } })
    if (!shipment) throw ApiError.notFound('Shipment not found')
    if (!canTransition(shipment.status, body.to)) {
      throw ApiError.conflict(`Illegal transition: ${shipment.status} → ${body.to}`)
    }

    const now = new Date()
    const data: Prisma.ShipmentUpdateInput = { status: body.to }
    if (body.to === 'DELIVERED') data.deliveredAt = now
    if (body.to === 'POD_RECEIVED') data.podReceivedAt = now
    if (body.to === 'CANCELLED') {
      data.cancelledAt = now
      data.cancellationReason = body.reason
    }

    const updated = await db.$transaction(async (tx) => {
      const lock = await tx.shipment.updateMany({ where: { id, status: shipment.status }, data: { status: body.to } })
      if (lock.count === 0) throw ApiError.conflict('Shipment status changed concurrently — retry')
      await tx.shipment.update({ where: { id }, data })

      // Freight landed: accrue the carrier payout exactly once (idempotent).
      const settlement =
        body.to === 'DELIVERED' || body.to === 'POD_RECEIVED' ? await accrueSettlement(tx, shipment) : null

      const event = await tx.shipmentEvent.create({
        data: {
          shipmentId: id,
          type: 'STATUS_CHANGED',
          description: EVENT_DESCRIPTIONS[body.to] ?? `Status changed to ${body.to}`,
          actorId: user.sub,
          actorRole: user.role,
          metadata: { from: shipment.status, to: body.to, reason: body.reason } as never,
        },
      })
      return { event, settlement }
    })

    const recipients = await db.user.findMany({
      where: {
        isActive: true,
        OR: [{ customerId: shipment.customerId }, { carrierId: shipment.carrierId ?? '__none__' }],
      },
      select: { id: true },
    })
    for (const r of recipients) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: r.id,
          title: `${shipment.number} — ${EVENT_DESCRIPTIONS[body.to] ?? body.to}`,
          body: `Shipment status updated to ${body.to}.`,
          level: 'INFO',
          metadata: { shipmentId: id },
        },
        idempotencyKey: `status:${id}:${body.to}:${r.id}`,
      })
    }

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'shipment.advance',
      entityType: 'Shipment',
      entityId: id,
      metadata: { from: shipment.status, to: body.to },
    })

    if (updated.settlement) {
      const carrierUsers = await db.user.findMany({
        where: { carrierId: shipment.carrierId, isActive: true, role: 'CARRIER' },
        select: { id: true },
      })
      for (const u of carrierUsers) {
        await enqueue({
          type: 'notification.send',
          payload: {
            userId: u.id,
            title: `Payout accrued — ${shipment.number}`,
            body: `Settlement ${updated.settlement.number} for shipment ${shipment.number} is pending — $${Number(updated.settlement.amount).toLocaleString()} awaits ops payment.`,
            level: 'SUCCESS',
            metadata: { shipmentId: id, settlementId: updated.settlement.id },
          },
          idempotencyKey: `settlement-accrued:${updated.settlement.id}:${u.id}`,
        })
      }
    }

    return ok({ id, status: body.to, eventId: updated.event.id, settlementAccrued: updated.settlement?.number ?? null })
  } catch (error) {
    return fail(error)
  }
}
