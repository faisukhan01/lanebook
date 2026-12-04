import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { quotePriceSchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'
import { Prisma } from '@prisma/client'

/**
 * POST /api/v1/quotes/:id/price — ops team prices and issues a quote.
 * Moves SUBMITTED → QUOTED, records margin, notifies the customer.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('ADMIN')
    const { id } = await params
    const body = quotePriceSchema.parse(await req.json())

    const quote = await db.quote.findUnique({ where: { id } })
    if (!quote) throw ApiError.notFound('Quote not found')
    if (quote.status !== 'SUBMITTED') {
      throw ApiError.conflict(`Quote is ${quote.status} — only SUBMITTED quotes can be priced`)
    }

    const validUntil = body.validUntil ?? new Date(Date.now() + 1000 * 60 * 60 * 24 * 7)
    const marginPct =
      body.costRate && body.costRate > 0
        ? new Prisma.Decimal(((body.quotedRate - body.costRate) / body.quotedRate) * 100).toDecimalPlaces(2)
        : null

    const updated = await db.quote.update({
      where: { id },
      data: {
        status: 'QUOTED',
        quotedRate: new Prisma.Decimal(body.quotedRate),
        costRate: body.costRate !== undefined ? new Prisma.Decimal(body.costRate) : undefined,
        marginPct: marginPct ?? undefined,
        validUntil,
        internalNotes: body.internalNotes ?? undefined,
        quotedById: user.sub,
        quotedAt: new Date(),
      },
    })

    const customerUsers = await db.user.findMany({
      where: { customerId: quote.customerId, isActive: true },
      select: { id: true },
    })
    for (const cu of customerUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: cu.id,
          title: `Quote ${quote.number} issued`,
          body: `Your quote has been priced at $${body.quotedRate.toLocaleString()} and is ready to review.`,
          level: 'SUCCESS',
          metadata: { quoteId: quote.id },
        },
        idempotencyKey: `quote-issued:${quote.id}:${cu.id}`,
      })
    }

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'quote.price',
      entityType: 'Quote',
      entityId: quote.id,
      metadata: { quotedRate: body.quotedRate, costRate: body.costRate ?? null },
    })

    return ok({ id: updated.id, status: updated.status, quotedRate: updated.quotedRate, validUntil: updated.validUntil })
  } catch (error) {
    return fail(error)
  }
}
