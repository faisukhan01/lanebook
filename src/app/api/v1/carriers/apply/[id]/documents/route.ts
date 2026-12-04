import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { saveUpload, UploadError } from '@/lib/storage'
import { audit } from '@/lib/audit'
import type { CarrierDocType } from '@prisma/client'

const DOC_TYPES = new Set<CarrierDocType>(['MC_AUTHORITY', 'INSURANCE_CERT', 'W9', 'SIGNED_RATE_CON', 'OTHER'])

/**
 * POST /api/v1/carriers/apply/:id/documents — public multipart document upload.
 * Only allowed while the application is PENDING/UNDER_REVIEW (before an account
 * is provisioned). One file per doc type — re-upload replaces the previous file.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const form = await req.formData()

    const type = String(form.get('type') ?? '')
    if (!DOC_TYPES.has(type as CarrierDocType)) {
      throw ApiError.badRequest('Invalid document type — expected MC_AUTHORITY, INSURANCE_CERT, W9, SIGNED_RATE_CON or OTHER')
    }

    const file = form.get('file')
    if (!(file instanceof File)) throw ApiError.badRequest('Missing "file" field in multipart form')

    const carrier = await db.carrier.findUnique({ where: { id }, select: { id: true, status: true, legalName: true } })
    if (!carrier) throw ApiError.notFound('Carrier application not found')
    if (carrier.status === 'APPROVED' || carrier.status === 'REJECTED' || carrier.status === 'SUSPENDED') {
      throw ApiError.conflict('This application is closed — documents can no longer be uploaded')
    }

    let stored
    try {
      stored = await saveUpload({ folder: 'carrier-docs', file })
    } catch (err) {
      if (err instanceof UploadError) throw ApiError.unprocessable(err.message)
      throw err
    }

    // @@unique([carrierId, type]) — replace any previous upload atomically.
    await db.carrierDocument.upsert({
      where: { carrierId_type: { carrierId: id, type: type as CarrierDocType } },
      create: {
        carrierId: id,
        type: type as CarrierDocType,
        fileName: stored.fileName,
        fileKey: stored.fileKey,
        status: 'UPLOADED',
      },
      update: {
        fileName: stored.fileName,
        fileKey: stored.fileKey,
        status: 'UPLOADED',
        reviewedById: null,
        reviewedAt: null,
        notes: null,
      },
    })

    await audit({
      action: 'carrier.document.upload',
      entityType: 'Carrier',
      entityId: id,
      metadata: { type, fileName: stored.fileName, sizeBytes: stored.sizeBytes, by: 'applicant' },
    })

    return ok({ carrierId: id, type, fileName: stored.fileName }, undefined, 201)
  } catch (error) {
    return fail(error)
  }
}
