import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'
import { EVENT_DESCRIPTIONS } from '@/lib/domain/lifecycle'

/**
 * POST /api/v1/rate-confirmations/:id/accept — carrier accepts the tender.
 * One atomic transaction: rate con → ACCEPTED, shipment gets carrierRate and
 * carrier assignment (CARRIER_ASSIGNED event) and auto-advances BOOKED →
 * DISPATCHED (STATUS_CHANGED event). Ops and the customer are notified.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('CARRIER')
    const { id } = await params

    const rc = await db.rateConfirmation.findUnique({
      where: { id },
      include: { shipment: { select: { id: true, number: true, status: true, carrierId: true, customerId: true } } },
    })
    if (!rc) throw ApiError.notFound('Rate confirmation not found')
    if (rc.carrierId !== user.carrierId) throw ApiError.forbidden('This offer belongs to another carrier')

    const accepted = await db.$transaction(async (tx) => {
      const lock = await tx.rateConfirmation.updateMany({
        where: { id, status: 'SENT' },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      })
      if (lock.count === 0) {
        throw ApiError.conflict(`Rate confirmation ${rc.number} is no longer open for acceptance (current: ${rc.status})`)
      }

      const shipment = rc.shipment
      if (shipment.carrierId && shipment.carrierId !== rc.carrierId) {
        throw ApiError.conflict('Shipment was already assigned to another carrier')
      }

      const now = new Date()
      const events: string[] = []

      if (!shipment.carrierId) {
        await tx.shipment.update({ where: { id: shipment.id }, data: { carrierId: rc.carrierId } })
        await tx.shipmentEvent.create({
          data: {
            shipmentId: shipment.id,
            type: 'CARRIER_ASSIGNED',
            description: `Carrier assigned — ${user.name}`,
            actorId: user.sub,
            actorRole: user.role,
            metadata: { carrierId: rc.carrierId, rateConfirmation: rc.number } as never,
          },
        })
        events.push('CARRIER_ASSIGNED')
      }

      if (shipment.status === 'BOOKED') {
        await tx.shipment.update({
          where: { id: shipment.id },
          data: { status: 'DISPATCHED' },
        })
        await tx.shipmentEvent.create({
          data: {
            shipmentId: shipment.id,
            type: 'STATUS_CHANGED',
            description: EVENT_DESCRIPTIONS.DISPATCHED!,
            actorId: user.sub,
            actorRole: user.role,
            metadata: { from: 'BOOKED', to: 'DISPATCHED', via: 'rate_confirmation_accept' } as never,
          },
        })
        events.push('DISPATCHED')
      }

      await tx.shipment.update({
        where: { id: shipment.id },
        data: { carrierRate: rc.rate },
      })

      return { shipment, events }
    })

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'rateconf.accept',
      entityType: 'RateConfirmation',
      entityId: rc.id,
      metadata: { number: rc.number, shipmentNumber: accepted.shipment.number, rate: rc.rate },
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        adminBroadcast: true,
        title: `Tender accepted — ${accepted.shipment.number}`,
        body: `${user.name} accepted rate con ${rc.number} at $${Number(rc.rate).toLocaleString()}. Load is dispatched.`,
        level: 'SUCCESS',
        metadata: { shipmentId: accepted.shipment.id, rateConfirmationId: rc.id },
      },
      idempotencyKey: `rc-accepted-admin:${rc.id}`,
    })

    const customerUsers = await db.user.findMany({
      where: { customerId: accepted.shipment.customerId, isActive: true, role: 'CUSTOMER' },
      select: { id: true },
    })
    for (const u of customerUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: u.id,
          title: `Carrier assigned — ${accepted.shipment.number}`,
          body: `A carrier accepted your load ${accepted.shipment.number} and is now en route to pickup.`,
          level: 'SUCCESS',
          metadata: { shipmentId: accepted.shipment.id },
        },
        idempotencyKey: `rc-accepted-customer:${rc.id}:${u.id}`,
      })
    }

    return ok({ id: rc.id, number: rc.number, status: 'ACCEPTED', shipmentStatus: accepted.events.includes('DISPATCHED') ? 'DISPATCHED' : accepted.shipment.status })
  } catch (error) {
    return fail(error)
  }
}
