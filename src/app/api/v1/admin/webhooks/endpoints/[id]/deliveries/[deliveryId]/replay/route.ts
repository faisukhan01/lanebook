import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { enqueue } from '@/lib/workflow/engine'

type Params = { params: Promise<{ id: string; deliveryId: string }> }

/**
 * POST /api/v1/admin/webhooks/endpoints/:id/deliveries/:deliveryId/replay —
 * re-enqueue a dead-lettered delivery (manual DLQ drain).
 */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    await requireRole('ADMIN')
    const { id, deliveryId } = await params

    const delivery = await db.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: { select: { id: true, active: true } } },
    })
    if (!delivery || delivery.endpointId !== id) throw ApiError.notFound('Delivery not found')
    if (delivery.status === 'PENDING') throw ApiError.conflict('Delivery is already queued')

    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: { status: 'PENDING', lastError: null, attempts: 0 },
    })
    await enqueue({
      type: 'webhook.deliver',
      payload: { deliveryId: delivery.id },
      priority: 3,
      maxAttempts: 8,
      idempotencyKey: `wh-delivery:${delivery.id}:replay:${Date.now()}`,
    })

    return ok({ replayed: true, id: delivery.id })
  } catch (error) {
    return fail(error)
  }
}
