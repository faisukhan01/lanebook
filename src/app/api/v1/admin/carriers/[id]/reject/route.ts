import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { carrierRejectSchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/admin/carriers/:id/reject — decline an application with reason.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params
    const body = carrierRejectSchema.parse(await req.json())

    const carrier = await db.carrier.findUnique({ where: { id }, select: { id: true, status: true, legalName: true } })
    if (!carrier) throw ApiError.notFound('Carrier not found')
    if (carrier.status === 'APPROVED') throw ApiError.conflict('An approved carrier cannot be rejected — suspend instead')

    await db.carrier.update({
      where: { id },
      data: {
        status: 'REJECTED',
        notes: body.reason,
        reviewedById: admin.sub,
        reviewedAt: new Date(),
      },
    })

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'carrier.reject',
      entityType: 'Carrier',
      entityId: id,
      metadata: { reason: body.reason },
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        adminBroadcast: true,
        title: 'Carrier application rejected',
        body: `${carrier.legalName} was rejected — ${body.reason}`,
        level: 'WARNING',
        metadata: { carrierId: id },
      },
      idempotencyKey: `carrier-rejected:${id}`,
    })

    return ok({ id, status: 'REJECTED' })
  } catch (error) {
    return fail(error)
  }
}
