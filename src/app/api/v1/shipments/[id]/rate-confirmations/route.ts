import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { rateConfCreateSchema } from '@/lib/domain/schemas'
import { nextNumber } from '@/lib/domain/numbers'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/shipments/:id/rate-confirmations — tender a booked load to a carrier.
 * Creates the rate confirmation (optionally sending it in the same call).
 * Business rule: one open (DRAFT/SENT) or accepted rate con per shipment.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params
    const body = rateConfCreateSchema.parse(await req.json())

    const shipment = await db.shipment.findUnique({ where: { id }, select: { id: true, number: true, status: true } })
    if (!shipment) throw ApiError.notFound('Shipment not found')
    if (['CANCELLED', 'DELIVERED', 'POD_RECEIVED'].includes(shipment.status)) {
      throw ApiError.conflict(`Cannot tender a ${shipment.status.toLowerCase().replaceAll('_', ' ')} shipment`)
    }

    const carrier = await db.carrier.findUnique({
      where: { id: body.carrierId },
      select: { id: true, status: true, legalName: true },
    })
    if (!carrier) throw ApiError.notFound('Carrier not found')
    if (carrier.status !== 'APPROVED') throw ApiError.conflict('Only approved carriers can be tendered freight')

    const open = await db.rateConfirmation.findFirst({
      where: { shipmentId: id, status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] } },
      select: { id: true, number: true, status: true },
    })
    if (open) {
      throw ApiError.conflict(
        open.status === 'ACCEPTED'
          ? `Shipment is already assigned — rate confirmation ${open.number} was accepted`
          : `Rate confirmation ${open.number} is already ${open.status.toLowerCase()} for this shipment`,
      )
    }

    const number = await nextNumber('RC')
    const rc = await db.rateConfirmation.create({
      data: {
        number,
        shipmentId: id,
        carrierId: body.carrierId,
        rate: body.rate,
        status: 'DRAFT',
      },
      select: { id: true, number: true, rate: true, status: true },
    })

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'rateconf.create',
      entityType: 'RateConfirmation',
      entityId: rc.id,
      metadata: { shipmentNumber: shipment.number, carrierId: body.carrierId, rate: body.rate },
    })

    // Optional same-call dispatch of the tender.
    if (body.send) {
      await db.rateConfirmation.update({
        where: { id: rc.id },
        data: { status: 'SENT', sentAt: new Date() },
      })

      const carrierUsers = await db.user.findMany({
        where: { carrierId: body.carrierId, role: 'CARRIER', isActive: true },
        select: { id: true },
      })
      for (const u of carrierUsers) {
        await enqueue({
          type: 'notification.send',
          payload: {
            userId: u.id,
            title: `New load offer — ${shipment.number}`,
            body: `Ops tendered ${shipment.number} at $${Number(body.rate).toLocaleString()} (rate con ${number}). Review it in your Rate Inbox.`,
            level: 'INFO',
            metadata: { shipmentId: id, rateConfirmationId: rc.id },
          },
          idempotencyKey: `rc-sent:${rc.id}:${u.id}`,
        })
      }
    }

    return ok({ id: rc.id, number: rc.number, status: body.send ? 'SENT' : 'DRAFT' }, undefined, 201)
  } catch (error) {
    return fail(error)
  }
}
