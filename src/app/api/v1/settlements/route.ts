import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'

/**
 * GET /api/v1/settlements — carrier payout records, role-scoped.
 * CARRIER: only their own settlements. ADMIN: every settlement in the network.
 * Returns the rows plus role-appropriate money totals for the stat cards.
 */
export async function GET() {
  try {
    const user = await requireRole('CARRIER', 'ADMIN')

    if (user.role === 'CARRIER' && !user.carrierId) throw ApiError.forbidden('No carrier profile linked to this account')

    const where = user.role === 'CARRIER' ? { carrierId: user.carrierId } : {}

    const settlements = await db.settlement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        shipment: {
          select: {
            id: true,
            number: true,
            status: true,
            origin: true,
            destination: true,
            commodity: true,
            customerRate: true,
            deliveredAt: true,
            podReceivedAt: true,
          },
        },
        carrier: { select: { legalName: true, mcNumber: true } },
      },
    })

    const rows = settlements.map((s) => ({
      id: s.id,
      number: s.number,
      amount: Number(s.amount),
      currency: s.currency,
      status: s.status,
      method: s.method,
      reference: s.reference,
      notes: s.notes,
      paidAt: s.paidAt,
      createdAt: s.createdAt,
      shipment: {
        id: s.shipment.id,
        number: s.shipment.number,
        status: s.shipment.status,
        origin: s.shipment.origin,
        destination: s.shipment.destination,
        commodity: s.shipment.commodity,
        customerRate: Number(s.shipment.customerRate),
        deliveredAt: s.shipment.deliveredAt,
        podReceivedAt: s.shipment.podReceivedAt,
      },
      carrier: { legalName: s.carrier.legalName, mcNumber: s.carrier.mcNumber },
    }))

    const sum = (filter: (r: (typeof rows)[number]) => boolean) =>
      rows.filter(filter).reduce((acc, r) => acc + r.amount, 0)

    const totals = {
      totalCount: rows.length,
      totalAmount: sum(() => true),
      pendingCount: rows.filter((r) => r.status === 'PENDING').length,
      pendingAmount: sum((r) => r.status === 'PENDING'),
      paidCount: rows.filter((r) => r.status === 'PAID').length,
      paidAmount: sum((r) => r.status === 'PAID'),
    }

    return ok({ settlements: rows, totals })
  } catch (error) {
    return fail(error)
  }
}
