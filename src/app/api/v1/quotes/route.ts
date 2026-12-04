import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { quoteSubmitSchema } from '@/lib/domain/schemas'
import { nextNumber } from '@/lib/domain/numbers'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/** GET /api/v1/quotes — role-scoped quote list (admin: all, customer: own). */
export async function GET(req: NextRequest) {
  try {
    const user = await requireRole('ADMIN', 'CUSTOMER')
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const take = Math.min(Number(searchParams.get('take') ?? 100), 200)

    const where = {
      ...(user.role === 'CUSTOMER' ? { customerId: user.customerId! } : {}),
      ...(status ? { status: status as never } : {}),
    }

    const [quotes, total] = await Promise.all([
      db.quote.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        include: { customer: { select: { companyName: true } } },
      }),
      db.quote.count({ where }),
    ])

    return ok(
      quotes.map((q) => ({
        id: q.id,
        number: q.number,
        status: q.status,
        customer: q.customer.companyName,
        origin: q.origin,
        destination: q.destination,
        equipmentType: q.equipmentType,
        commodity: q.commodity,
        weightLbs: q.weightLbs,
        pickupDate: q.pickupDate,
        quotedRate: q.quotedRate,
        validUntil: q.validUntil,
        createdAt: q.createdAt,
      })),
      { total, count: quotes.length },
    )
  } catch (error) {
    return fail(error)
  }
}

/** POST /api/v1/quotes — customer submits a quote request. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireRole('CUSTOMER')
    if (!user.customerId) throw ApiError.forbidden('No customer account linked to this user')

    const body = quoteSubmitSchema.parse(await req.json())
    const number = await nextNumber('Q')

    const quote = await db.quote.create({
      data: {
        number,
        customerId: user.customerId,
        status: 'SUBMITTED',
        origin: body.origin as never,
        destination: body.destination as never,
        equipmentType: body.equipmentType,
        commodity: body.commodity,
        weightLbs: body.weightLbs,
        pickupDate: body.pickupDate,
        deliveryDate: body.deliveryDate,
        customerNotes: body.customerNotes,
        validUntil: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
      },
    })

    await db.outboxEvent.create({
      data: {
        aggregateType: 'Quote',
        aggregateId: quote.id,
        type: 'notification.send',
        payload: {
          adminBroadcast: true,
          title: 'New quote request',
          body: `${number} — ${body.commodity} from ${body.origin.city}, ${body.origin.state} to ${body.destination.city}, ${body.destination.state}`,
          level: 'INFO',
        } as never,
      },
    })

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'quote.submit',
      entityType: 'Quote',
      entityId: quote.id,
      metadata: { number },
    })

    return ok({ id: quote.id, number: quote.number, status: quote.status }, undefined, 201)
  } catch (error) {
    return fail(error)
  }
}
