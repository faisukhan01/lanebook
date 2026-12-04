import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { quoteDeclineSchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/** POST /api/v1/quotes/:id/decline — customer declines a quote. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('CUSTOMER')
    const { id } = await params
    const body = quoteDeclineSchema.parse(await req.json().catch(() => ({})))

    const quote = await db.quote.findUnique({ where: { id } })
    if (!quote) throw ApiError.notFound('Quote not found')
    if (quote.customerId !== user.customerId) throw ApiError.forbidden()
    if (quote.status !== 'QUOTED' && quote.status !== 'SUBMITTED') {
      throw ApiError.conflict(`Quote is ${quote.status} and can no longer be declined`)
    }

    const updated = await db.quote.update({
      where: { id },
      data: { status: 'DECLINED', declinedAt: new Date(), declinedReason: body.reason },
    })

    const adminUsers = await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })
    for (const admin of adminUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: admin.id,
          title: `Quote ${quote.number} declined`,
          body: body.reason || 'The customer declined this quote.',
          level: 'WARNING',
          metadata: { quoteId: quote.id },
        },
        idempotencyKey: `quote-declined:${quote.id}:${admin.id}`,
      })
    }

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'quote.decline',
      entityType: 'Quote',
      entityId: quote.id,
      metadata: { reason: body.reason ?? null },
    })

    return ok({ id: updated.id, status: updated.status })
  } catch (error) {
    return fail(error)
  }
}
