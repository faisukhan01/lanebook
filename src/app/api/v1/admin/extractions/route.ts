import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import type { ExtractionStatus } from '@prisma/client'

const STATUSES = new Set<ExtractionStatus>(['PENDING', 'RUNNING', 'COMPLETED', 'NEEDS_REVIEW', 'FAILED'])

/**
 * GET /api/v1/admin/extractions?status= — AI Document Desk queue.
 * Every shipment document with its extraction status, confidence and parsed
 * fields so ops can review low-confidence extractions in one place.
 */
export async function GET(req: NextRequest) {
  try {
    await requireRole('ADMIN')
    const statusParam = req.nextUrl.searchParams.get('status') ?? ''

    const documents = await db.shipmentDocument.findMany({
      where: statusParam && STATUSES.has(statusParam as ExtractionStatus)
        ? { extraction: { status: statusParam as ExtractionStatus } }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        shipment: { select: { id: true, number: true, status: true, customer: { select: { companyName: true } } } },
        extraction: {
          select: { id: true, engine: true, status: true, confidence: true, output: true, error: true, reviewedAt: true },
        },
      },
    })

    const [pending, needsReview, completed, failed] = await Promise.all([
      db.extraction.count({ where: { status: 'PENDING' } }),
      db.extraction.count({ where: { status: 'NEEDS_REVIEW' } }),
      db.extraction.count({ where: { status: 'COMPLETED' } }),
      db.extraction.count({ where: { status: 'FAILED' } }),
    ])

    return ok({
      summary: { pending, needsReview, completed, failed },
      items: documents.map((d) => ({
        id: d.id,
        type: d.type,
        fileName: d.fileName,
        fileKey: d.fileKey,
        docStatus: d.status,
        createdAt: d.createdAt,
        shipment: { id: d.shipment.id, number: d.shipment.number, status: d.shipment.status, customer: d.shipment.customer.companyName },
        extraction: d.extraction
          ? {
              id: d.extraction.id,
              engine: d.extraction.engine,
              status: d.extraction.status,
              confidence: d.extraction.confidence,
              documentType:
                d.extraction.output && typeof d.extraction.output === 'object'
                  ? ((d.extraction.output as Record<string, unknown>).documentType as string) ?? null
                  : null,
              summary:
                d.extraction.output && typeof d.extraction.output === 'object'
                  ? ((d.extraction.output as Record<string, unknown>).summary as string) ?? null
                  : null,
              fields:
                d.extraction.output && typeof d.extraction.output === 'object'
                  ? ((d.extraction.output as Record<string, unknown>).fields as Record<string, unknown>) ?? null
                  : null,
              error: d.extraction.error,
              reviewedAt: d.extraction.reviewedAt,
            }
          : null,
      })),
    })
  } catch (error) {
    return fail(error)
  }
}
