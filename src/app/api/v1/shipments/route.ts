import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'

/**
 * GET /api/v1/shipments — role-scoped shipment list.
 * Admin sees the full board; customers see their freight; carriers see their assigned loads.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const take = Math.min(Number(searchParams.get('take') ?? 100), 200)

    const scope =
      user.role === 'CUSTOMER' ? { customerId: user.customerId! }
      : user.role === 'CARRIER' ? { carrierId: user.carrierId! }
      : {}

    const where = { ...scope, ...(status ? { status: status as never } : {}) }

    const [shipments, total] = await Promise.all([
      db.shipment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        include: {
          customer: { select: { companyName: true } },
          carrier: { select: { legalName: true } },
          _count: { select: { events: true, documents: true } },
          rateConfirmations: {
            where: { status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, number: true, status: true, rate: true, carrierId: true },
          },
        },
      }),
      db.shipment.count({ where }),
    ])

    return ok(
      shipments.map((s) => ({
        id: s.id,
        number: s.number,
        status: s.status,
        customer: s.customer.companyName,
        carrier: s.carrier?.legalName ?? null,
        origin: s.origin,
        destination: s.destination,
        equipmentType: s.equipmentType,
        commodity: s.commodity,
        weightLbs: s.weightLbs,
        pickupDate: s.pickupDate,
        deliveryDate: s.deliveryDate,
        customerRate: s.customerRate,
        lastPingAt: s.lastPingAt,
        currentLat: s.currentLat,
        currentLng: s.currentLng,
        createdAt: s.createdAt,
        eventCount: s._count.events,
        documentCount: s._count.documents,
        openRateCon: s.rateConfirmations[0]
          ? {
              id: s.rateConfirmations[0].id,
              number: s.rateConfirmations[0].number,
              status: s.rateConfirmations[0].status,
              rate: s.rateConfirmations[0].rate,
              carrierId: s.rateConfirmations[0].carrierId,
            }
          : null,
      })),
      { total, count: shipments.length },
    )
  } catch (error) {
    return fail(error)
  }
}
