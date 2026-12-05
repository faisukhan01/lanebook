import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { audit } from '@/lib/audit'

const reviewSchema = z.object({
  action: z.enum(['approve', 'correct', 'reject']),
  /** Corrected field values (action=correct) — merged over the extracted fields. */
  fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  summary: z.string().min(3).max(600).optional(),
  reason: z.string().min(3).max(400).optional(),
})

/**
 * POST /api/v1/admin/extractions/:id/review — human sign-off on an AI
 * extraction.
 *  - approve  → keep the parsed output, mark COMPLETED/PROCESSED
 *  - correct  → merge operator corrections over the parsed fields, confidence 1
 *  - reject   → document is not what the model thought; doc ARCHIVED
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('ADMIN')
    const { id } = await params
    const body = reviewSchema.parse(await req.json())

    const doc = await db.shipmentDocument.findUnique({
      where: { id },
      include: {
        extraction: true,
        shipment: { select: { id: true, number: true } },
      },
    })
    if (!doc) throw ApiError.notFound('Document not found')
    if (!doc.extraction) throw ApiError.conflict('This document has no extraction record')
    if (doc.extraction.status === 'RUNNING') {
      throw ApiError.conflict('Extraction is still running — wait for it to finish before reviewing')
    }

    const existingOutput =
      doc.extraction.output && typeof doc.extraction.output === 'object'
        ? (doc.extraction.output as Record<string, unknown>)
        : {}

    let output: Record<string, unknown>
    let extractionStatus: 'COMPLETED' | 'FAILED'
    let docStatus: 'PROCESSED' | 'ARCHIVED' | 'FAILED'

    if (body.action === 'approve') {
      output = { ...existingOutput, reviewed: true }
      extractionStatus = 'COMPLETED'
      docStatus = 'PROCESSED'
    } else if (body.action === 'correct') {
      if (!body.fields || Object.keys(body.fields).length === 0) {
        throw ApiError.badRequest('Provide at least one corrected field')
      }
      const fields = {
        ...((existingOutput.fields as Record<string, unknown>) ?? {}),
        ...body.fields,
      }
      output = {
        ...existingOutput,
        fields,
        summary: body.summary ?? (existingOutput.summary as string) ?? 'Operator-corrected extraction',
        confidence: 1,
        reviewed: true,
      }
      extractionStatus = 'COMPLETED'
      docStatus = 'PROCESSED'
    } else {
      if (!body.reason) throw ApiError.badRequest('A rejection reason is required')
      output = { ...existingOutput, rejectedReason: body.reason, reviewed: true }
      extractionStatus = 'FAILED'
      docStatus = 'ARCHIVED'
    }

    await db.$transaction(async (tx) => {
      await tx.extraction.update({
        where: { id: doc.extraction!.id },
        data: {
          status: extractionStatus,
          output: output as never,
          confidence: body.action === 'correct' ? 1 : doc.extraction!.confidence,
          reviewedById: user.sub,
          reviewedAt: new Date(),
        },
      })
      await tx.shipmentDocument.update({ where: { id: doc.id }, data: { status: docStatus } })
    })

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: `extraction.${body.action}`,
      entityType: 'ShipmentDocument',
      entityId: doc.id,
      metadata: { shipmentNumber: doc.shipment.number, action: body.action },
    })

    return ok({ id: doc.id, status: extractionStatus, docStatus })
  } catch (error) {
    return fail(error)
  }
}
