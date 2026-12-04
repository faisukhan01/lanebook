import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'

/** GET /api/v1/quotes/:id — role-scoped quote detail. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    const { id } = await params

    const quote = await db.quote.findUnique({
      where: { id },
      include: { customer: { select: { id: true, companyName: true, contactName: true, email: true } } },
    })
    if (!quote) throw ApiError.notFound('Quote not found')
    if (user.role === 'CUSTOMER' && quote.customerId !== user.customerId) throw ApiError.forbidden()

    return ok(quote)
  } catch (error) {
    return fail(error)
  }
}
