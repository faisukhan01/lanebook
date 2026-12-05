import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'

type Params = { params: Promise<{ id: string }> }

/**
 * GET /api/v1/admin/webhooks/endpoints/:id/deliveries — delivery log with
 * optional status filter (PENDING | DELIVERED | DEAD) for the ops console.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireRole('ADMIN')
    const { id } = await params
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const take = Math.min(Number(searchParams.get('take') ?? 50), 200)

    const endpoint = await db.webhookEndpoint.findUnique({ where: { id }, select: { id: true } })
    if (!endpoint) throw ApiError.notFound('Endpoint not found')

    const deliveries = await db.webhookDelivery.findMany({
      where: { endpointId: id, ...(status ? { status: status as never } : {}) },
      orderBy: { createdAt: 'desc' },
      take,
    })

    return ok(
      deliveries.map((d) => ({
        id: d.id,
        eventType: d.eventType,
        shipmentId: d.shipmentId,
        payload: d.payload,
        status: d.status,
        attempts: d.attempts,
        responseStatus: d.responseStatus,
        lastError: d.lastError,
        deliveredAt: d.deliveredAt,
        createdAt: d.createdAt,
      })),
    )
  } catch (error) {
    return fail(error)
  }
}
