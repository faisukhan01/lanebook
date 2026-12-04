import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'

/**
 * GET /api/v1/rate-confirmations — role-scoped list.
 * Admin sees the full tender book; carriers see their own offers.
 */
export async function GET(_req: NextRequest) {
  try {
    const user = await requireAuth()
    if (user.role === 'CUSTOMER') throw ApiError.forbidden('Rate confirmations are carrier/ops data')

    const where = user.role === 'CARRIER' ? { carrierId: user.carrierId! } : {}

    const rows = await db.rateConfirmation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        shipment: {
          select: {
            id: true,
            number: true,
            status: true,
            origin: true,
            destination: true,
            commodity: true,
            equipmentType: true,
            weightLbs: true,
            pickupDate: true,
            deliveryDate: true,
            customer: { select: { companyName: true } },
          },
        },
        carrier: { select: { legalName: true } },
      },
    })

    return ok(
      rows.map((rc) => ({
        id: rc.id,
        number: rc.number,
        rate: rc.rate,
        status: rc.status,
        sentAt: rc.sentAt,
        acceptedAt: rc.acceptedAt,
        declinedAt: rc.declinedAt,
        createdAt: rc.createdAt,
        carrier: rc.carrier.legalName,
        carrierId: rc.carrierId,
        shipment: {
          id: rc.shipment.id,
          number: rc.shipment.number,
          status: rc.shipment.status,
          customer: rc.shipment.customer.companyName,
          origin: rc.shipment.origin,
          destination: rc.shipment.destination,
          commodity: rc.shipment.commodity,
          equipmentType: rc.shipment.equipmentType,
          weightLbs: rc.shipment.weightLbs,
          pickupDate: rc.shipment.pickupDate,
          deliveryDate: rc.shipment.deliveryDate,
        },
      })),
      { total: rows.length },
    )
  } catch (error) {
    return fail(error)
  }
}
