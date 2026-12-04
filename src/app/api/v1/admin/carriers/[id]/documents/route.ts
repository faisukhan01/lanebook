import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { saveUpload, UploadError } from '@/lib/storage'
import { audit } from '@/lib/audit'
import type { CarrierDocType } from '@prisma/client'

const DOC_TYPES = new Set<CarrierDocType>(['MC_AUTHORITY', 'INSURANCE_CERT', 'W9', 'SIGNED_RATE_CON', 'OTHER'])

/**
 * POST /api/v1/admin/carriers/:id/documents — ops uploads on behalf of a carrier
 * (e.g. paperwork received by email). Multipart: `file` + `type`.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params
    const form = await req.formData()

    const type = String(form.get('type') ?? '')
    if (!DOC_TYPES.has(type as CarrierDocType)) {
      throw ApiError.badRequest('Invalid document type')
    }

    const file = form.get('file')
    if (!(file instanceof File)) throw ApiError.badRequest('Missing "file" field in multipart form')

    const carrier = await db.carrier.findUnique({ where: { id }, select: { id: true, legalName: true } })
    if (!carrier) throw ApiError.notFound('Carrier not found')

    let stored
    try {
      stored = await saveUpload({ folder: 'carrier-docs', file })
    } catch (err) {
      if (err instanceof UploadError) throw ApiError.unprocessable(err.message)
      throw err
    }

    await db.carrierDocument.upsert({
      where: { carrierId_type: { carrierId: id, type: type as CarrierDocType } },
      create: {
        carrierId: id,
        type: type as CarrierDocType,
        fileName: stored.fileName,
        fileKey: stored.fileKey,
        status: 'UPLOADED',
        reviewedById: admin.sub,
        reviewedAt: new Date(),
        notes: 'Uploaded by ops',
      },
      update: {
        fileName: stored.fileName,
        fileKey: stored.fileKey,
        status: 'UPLOADED',
        reviewedById: admin.sub,
        reviewedAt: new Date(),
        notes: 'Uploaded by ops',
      },
    })

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'carrier.document.upload',
      entityType: 'Carrier',
      entityId: id,
      metadata: { type, fileName: stored.fileName, by: 'admin' },
    })

    return ok({ carrierId: id, type, fileName: stored.fileName }, undefined, 201)
  } catch (error) {
    return fail(error)
  }
}
