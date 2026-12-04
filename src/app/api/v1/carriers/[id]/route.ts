import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'

/**
 * GET /api/v1/carriers/:id — carrier profile with documents.
 * Admins can inspect any carrier; carrier users can only read their own.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    const { id } = await params

    if (user.role === 'CARRIER' && user.carrierId !== id) {
      throw ApiError.forbidden('Carriers can only view their own profile')
    }
    if (user.role === 'CUSTOMER') throw ApiError.forbidden()

    const carrier = await db.carrier.findUnique({
      where: { id },
      include: {
        documents: { orderBy: { createdAt: 'asc' } },
        users: { where: { isActive: true }, select: { id: true, email: true, name: true } },
      },
    })
    if (!carrier) throw ApiError.notFound('Carrier not found')

    return ok({
      id: carrier.id,
      legalName: carrier.legalName,
      dbaName: carrier.dbaName,
      mcNumber: carrier.mcNumber,
      dotNumber: carrier.dotNumber,
      email: carrier.email,
      phone: carrier.phone,
      address: carrier.address,
      status: carrier.status,
      insuranceExpiry: carrier.insuranceExpiry,
      submittedAt: carrier.submittedAt,
      reviewedAt: carrier.reviewedAt,
      notes: carrier.notes,
      documents: carrier.documents.map((d) => ({
        id: d.id,
        type: d.type,
        fileName: d.fileName,
        fileKey: d.fileKey,
        status: d.status,
        expiryDate: d.expiryDate,
        reviewedAt: d.reviewedAt,
        notes: d.notes,
      })),
      users: carrier.users,
    })
  } catch (error) {
    return fail(error)
  }
}
