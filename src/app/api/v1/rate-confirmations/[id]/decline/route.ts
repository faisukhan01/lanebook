import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { rateConfDeclineSchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/rate-confirmations/:id/decline — carrier declines the tender
 * with a required reason. Ops is alerted so the load can be re-tendered.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('CARRIER')
    const { id } = await params
    const body = rateConfDeclineSchema.parse(await req.json())

    const rc = await db.rateConfirmation.findUnique({
      where: { id },
      include: { shipment: { select: { id: true, number: true } }, carrier: { select: { legalName: true } } },
    })
    if (!rc) throw ApiError.notFound('Rate confirmation not found')
    if (rc.carrierId !== user.carrierId) throw ApiError.forbidden('This offer belongs to another carrier')

    const lock = await db.rateConfirmation.updateMany({
      where: { id, status: 'SENT' },
      data: { status: 'DECLINED', declinedAt: new Date() },
    })
    if (lock.count === 0) {
      throw ApiError.conflict(`Rate confirmation ${rc.number} is no longer open (current: ${rc.status})`)
    }

    await db.shipmentEvent.create({
      data: {
        shipmentId: rc.shipment.id,
        type: 'EXCEPTION_RAISED',
        description: `Tender ${rc.number} declined by carrier — ${body.reason}`,
        actorId: user.sub,
        actorRole: user.role,
        metadata: { rateConfirmation: rc.number, reason: body.reason } as never,
      },
    })

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'rateconf.decline',
      entityType: 'RateConfirmation',
      entityId: rc.id,
      metadata: { number: rc.number, reason: body.reason },
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        adminBroadcast: true,
        title: `Tender declined — ${rc.shipment.number}`,
        body: `${rc.carrier.legalName} declined ${rc.number}: "${body.reason}". Re-tender the load to another carrier.`,
        level: 'WARNING',
        metadata: { shipmentId: rc.shipment.id, rateConfirmationId: rc.id },
      },
      idempotencyKey: `rc-declined:${rc.id}`,
    })

    return ok({ id: rc.id, number: rc.number, status: 'DECLINED' })
  } catch (error) {
    return fail(error)
  }
}
