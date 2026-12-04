import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/admin/carriers/:id/suspend — revoke network access.
 * Deactivates every portal login of the carrier so live sessions die on next
 * request (session loader checks isActive). Works on APPROVED carriers.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params

    const carrier = await db.carrier.findUnique({ where: { id }, select: { id: true, status: true, legalName: true } })
    if (!carrier) throw ApiError.notFound('Carrier not found')
    if (carrier.status !== 'APPROVED') throw ApiError.conflict('Only approved carriers can be suspended')

    await db.$transaction([
      db.carrier.update({ where: { id }, data: { status: 'SUSPENDED', reviewedById: admin.sub, reviewedAt: new Date() } }),
      db.user.updateMany({ where: { carrierId: id, isActive: true }, data: { isActive: false } }),
    ])

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'carrier.suspend',
      entityType: 'Carrier',
      entityId: id,
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        adminBroadcast: true,
        title: 'Carrier suspended',
        body: `${carrier.legalName} has been suspended — all carrier logins were deactivated.`,
        level: 'WARNING',
        metadata: { carrierId: id },
      },
      idempotencyKey: `carrier-suspended:${id}`,
    })

    return ok({ id, status: 'SUSPENDED' })
  } catch (error) {
    return fail(error)
  }
}
