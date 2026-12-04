import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/rate-confirmations/:id/send — dispatch the tender to the carrier.
 * Every active carrier user is notified with the load offer.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params

    const rc = await db.rateConfirmation.findUnique({
      where: { id },
      include: { shipment: { select: { id: true, number: true } }, carrier: { select: { id: true, legalName: true } } },
    })
    if (!rc) throw ApiError.notFound('Rate confirmation not found')
    if (rc.status !== 'DRAFT') throw ApiError.conflict(`Only draft rate confirmations can be sent (current: ${rc.status})`)

    await db.rateConfirmation.update({
      where: { id },
      data: { status: 'SENT', sentAt: new Date() },
    })

    const carrierUsers = await db.user.findMany({
      where: { carrierId: rc.carrier.id, role: 'CARRIER', isActive: true },
      select: { id: true },
    })
    for (const u of carrierUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: u.id,
          title: `New load offer — ${rc.shipment.number}`,
          body: `Ops tendered ${rc.shipment.number} at $${Number(rc.rate).toLocaleString()} (rate con ${rc.number}). Review it in your Rate Inbox.`,
          level: 'INFO',
          metadata: { shipmentId: rc.shipment.id, rateConfirmationId: rc.id },
        },
        idempotencyKey: `rc-sent:${rc.id}:${u.id}`,
      })
    }

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'rateconf.send',
      entityType: 'RateConfirmation',
      entityId: rc.id,
      metadata: { number: rc.number, carrierId: rc.carrier.id },
    })

    return ok({ id: rc.id, number: rc.number, status: 'SENT' })
  } catch (error) {
    return fail(error)
  }
}
