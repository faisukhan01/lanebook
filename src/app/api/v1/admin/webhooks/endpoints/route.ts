import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { webhookEndpointCreateSchema } from '@/lib/domain/schemas'
import { generateEndpointSecret } from '@/lib/webhooks/outbound'

/**
 * GET /api/v1/admin/webhooks/endpoints — list outbound subscriptions with
 * delivery counters (total / delivered / pending / dead) for ops dashboards.
 */
export async function GET(req: NextRequest) {
  try {
    await requireRole('ADMIN')

    const endpoints = await db.webhookEndpoint.findMany({
      orderBy: { createdAt: 'desc' },
      include: { deliveries: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, status: true, createdAt: true, eventType: true } } },
    })

    const counters = await db.webhookDelivery.groupBy({
      by: ['endpointId', 'status'],
      _count: { _all: true },
    })

    const countFor = (endpointId: string, status: string) =>
      counters.find((c) => c.endpointId === endpointId && c.status === status)?._count._all ?? 0

    return ok(
      endpoints.map((e) => ({
        id: e.id,
        label: e.label,
        url: e.url,
        events: e.events,
        active: e.active,
        createdAt: e.createdAt,
        maskedSecret: `${e.secret.slice(0, 11)}…${e.secret.slice(-4)}`,
        lastDelivery: e.deliveries[0] ?? null,
        deliveryCounts: {
          total: countFor(e.id, 'PENDING') + countFor(e.id, 'DELIVERED') + countFor(e.id, 'DEAD'),
          delivered: countFor(e.id, 'DELIVERED'),
          pending: countFor(e.id, 'PENDING'),
          dead: countFor(e.id, 'DEAD'),
        },
      })),
    )
  } catch (error) {
    return fail(error)
  }
}

/**
 * POST /api/v1/admin/webhooks/endpoints — create a subscription.
 * The signing secret is generated server-side and returned exactly once.
 */
export async function POST(req: NextRequest) {
  try {
    await requireRole('ADMIN')
    const body = await req.json().catch(() => null)
    const input = webhookEndpointCreateSchema.parse(body)

    const duplicate = await db.webhookEndpoint.findFirst({ where: { url: input.url }, select: { id: true } })
    if (duplicate) throw ApiError.conflict('An endpoint with this URL already exists')

    const secret = generateEndpointSecret()
    const endpoint = await db.webhookEndpoint.create({
      data: {
        label: input.label,
        url: input.url,
        events: input.events,
        active: input.active ?? true,
        secret,
      },
    })

    return ok(
      {
        id: endpoint.id,
        label: endpoint.label,
        url: endpoint.url,
        events: endpoint.events,
        active: endpoint.active,
        createdAt: endpoint.createdAt,
        secret, // returned once — store it on the consumer side
      },
      undefined,
      201,
    )
  } catch (error) {
    return fail(error)
  }
}
