import { db } from '@/lib/db'
import { ok, fail } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { TERMINAL_STATUSES } from '@/lib/domain/lifecycle'

/** GET /api/v1/admin/overview — ops KPIs for the control tower dashboard. */
export async function GET() {
  try {
    await requireRole('ADMIN')

    const [
      quotesPending,
      shipmentsActive,
      deliveredThisMonth,
      carriersApproved,
      carriersPending,
      revenueBooked,
      revenueDelivered,
      recentEvents,
    ] = await Promise.all([
      db.quote.count({ where: { status: 'SUBMITTED' } }),
      db.shipment.count({ where: { status: { notIn: TERMINAL_STATUSES } } }),
      db.shipment.count({ where: { status: { in: ['DELIVERED', 'POD_RECEIVED'] }, deliveredAt: { gte: new Date(new Date().setDate(1)) } } }),
      db.carrier.count({ where: { status: 'APPROVED' } }),
      db.carrier.count({ where: { status: { in: ['PENDING', 'UNDER_REVIEW'] } } }),
      db.shipment.aggregate({ _sum: { customerRate: true }, where: { status: { notIn: ['CANCELLED'] } } }),
      db.shipment.aggregate({ _sum: { customerRate: true }, where: { status: { in: ['DELIVERED', 'POD_RECEIVED'] } } }),
      db.shipmentEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
        include: { shipment: { select: { number: true } } },
      }),
    ])

    return ok({
      quotesPending,
      shipmentsActive,
      deliveredThisMonth,
      carriers: { approved: carriersApproved, pending: carriersPending },
      revenue: {
        booked: Number(revenueBooked._sum.customerRate ?? 0),
        delivered: Number(revenueDelivered._sum.customerRate ?? 0),
      },
      recentEvents: recentEvents.map((e) => ({
        id: e.id,
        number: e.shipment.number,
        type: e.type,
        description: e.description,
        createdAt: e.createdAt,
      })),
    })
  } catch (error) {
    return fail(error)
  }
}
