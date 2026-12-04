import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { carrierDocumentReviewSchema } from '@/lib/domain/schemas'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/admin/carriers/:id/documents/:docId/review — document sign-off.
 * Sets verification status (and optionally the document expiry, e.g. the
 * insurance certificate's coverage end date).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  try {
    const admin = await requireRole('ADMIN')
    const { id, docId } = await params
    const body = carrierDocumentReviewSchema.parse(await req.json())

    const doc = await db.carrierDocument.findUnique({ where: { id: docId }, select: { id: true, carrierId: true, type: true } })
    if (!doc || doc.carrierId !== id) throw ApiError.notFound('Document not found for this carrier')

    await db.carrierDocument.update({
      where: { id: docId },
      data: {
        status: body.status,
        expiryDate: body.expiryDate,
        reviewedById: admin.sub,
        reviewedAt: new Date(),
        notes: body.notes,
      },
    })

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'carrier.document.review',
      entityType: 'CarrierDocument',
      entityId: docId,
      metadata: { carrierId: id, type: doc.type, status: body.status, expiryDate: body.expiryDate },
    })

    return ok({ id: docId, status: body.status })
  } catch (error) {
    return fail(error)
  }
}
