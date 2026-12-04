import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'

/** GET /api/v1/shipments/:id — role-scoped shipment detail with full timeline. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    const { id } = await params

    const shipment = await db.shipment.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, companyName: true, contactName: true, email: true } },
        carrier: { select: { id: true, legalName: true, mcNumber: true, phone: true } },
        events: {
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: { actor: { select: { name: true } } },
        },
        pings: { orderBy: { recordedAt: 'asc' }, take: 200, select: { lat: true, lng: true, recordedAt: true, speedKph: true } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    })
    if (!shipment) throw ApiError.notFound('Shipment not found')

    if (user.role === 'CUSTOMER' && shipment.customerId !== user.customerId) throw ApiError.forbidden()
    if (user.role === 'CARRIER' && shipment.carrierId !== user.carrierId) throw ApiError.forbidden()

    // Customers never see cost-side data.
    const { carrierRate, ...safe } = shipment
    return ok(user.role === 'CUSTOMER' ? { ...safe, carrierRate: undefined, quote: undefined } : shipment)
  } catch (error) {
    return fail(error)
  }
}
