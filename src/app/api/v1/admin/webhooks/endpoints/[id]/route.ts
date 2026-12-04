import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { webhookEndpointUpdateSchema } from '@/lib/domain/schemas'
import { generateEndpointSecret } from '@/lib/webhooks/outbound'

type Params = { params: Promise<{ id: string }> }

/** GET /api/v1/admin/webhooks/endpoints/:id — endpoint detail incl. secret preview mask. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireRole('ADMIN')
    const { id } = await params
    const endpoint = await db.webhookEndpoint.findUnique({ where: { id } })
    if (!endpoint) throw ApiError.notFound('Endpoint not found')
    return ok({
      id: endpoint.id,
      label: endpoint.label,
      url: endpoint.url,
      events: endpoint.events,
      active: endpoint.active,
      createdAt: endpoint.createdAt,
      maskedSecret: `${endpoint.secret.slice(0, 11)}…${endpoint.secret.slice(-4)}`,
    })
  } catch (error) {
    return fail(error)
  }
}

/** PATCH /api/v1/admin/webhooks/endpoints/:id — update, pause/resume, rotate secret. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireRole('ADMIN')
    const { id } = await params
    const body = await req.json().catch(() => null)
    const input = webhookEndpointUpdateSchema.parse(body)

    const existing = await db.webhookEndpoint.findUnique({ where: { id }, select: { id: true } })
    if (!existing) throw ApiError.notFound('Endpoint not found')

    const data: Record<string, unknown> = {}
    if (input.label !== undefined) data.label = input.label
    if (input.url !== undefined) data.url = input.url
    if (input.events !== undefined) data.events = input.events
    if (input.active !== undefined) data.active = input.active
    if (input.rotateSecret) data.secret = generateEndpointSecret()

    const endpoint = await db.webhookEndpoint.update({ where: { id }, data })
    return ok({
      id: endpoint.id,
      label: endpoint.label,
      url: endpoint.url,
      events: endpoint.events,
      active: endpoint.active,
      ...(input.rotateSecret ? { secret: endpoint.secret } : {}), // returned once on rotation
    })
  } catch (error) {
    return fail(error)
  }
}

/** DELETE /api/v1/admin/webhooks/endpoints/:id — remove subscription (cascades deliveries). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireRole('ADMIN')
    const { id } = await params
    const existing = await db.webhookEndpoint.findUnique({ where: { id }, select: { id: true } })
    if (!existing) throw ApiError.notFound('Endpoint not found')
    await db.webhookEndpoint.delete({ where: { id } })
    return ok({ deleted: true, id })
  } catch (error) {
    return fail(error)
  }
}
