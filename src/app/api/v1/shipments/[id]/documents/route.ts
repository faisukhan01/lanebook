import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { saveUpload, UploadError } from '@/lib/storage'
import { audit } from '@/lib/audit'
import { enqueue } from '@/lib/workflow/engine'
import { EVENT_DESCRIPTIONS } from '@/lib/domain/lifecycle'
import { accrueSettlement, type AccruedSettlement } from '@/lib/domain/settlements'
import type { ShipmentDocType } from '@prisma/client'

const DOC_TYPES = new Set<ShipmentDocType>(['BOL', 'INVOICE', 'RATE_CONFIRMATION', 'POD', 'OTHER'])

/** Room for the post-response AI extraction drain (Vercel functions: Hobby max 60s). */
export const maxDuration = 60

/**
 * GET /api/v1/shipments/:id/documents — role-scoped document list (with AI
 * extraction status for every document).
 * POST /api/v1/shipments/:id/documents — multipart upload (ADMIN or the
 * assigned carrier). Uploading a POD while the shipment is AT_DELIVERY or
 * DELIVERED atomically files it and advances the lifecycle to POD_RECEIVED.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('ADMIN', 'CARRIER', 'CUSTOMER')
    const { id } = await params

    const shipment = await db.shipment.findUnique({
      where: { id },
      select: { id: true, customerId: true, carrierId: true, status: true },
    })
    if (!shipment) throw ApiError.notFound('Shipment not found')

    if (user.role === 'CUSTOMER' && shipment.customerId !== user.customerId) throw ApiError.forbidden()
    if (user.role === 'CARRIER' && shipment.carrierId !== user.carrierId) throw ApiError.forbidden()

    const documents = await db.shipmentDocument.findMany({
      where: { shipmentId: id },
      orderBy: { createdAt: 'desc' },
      include: {
        extraction: {
          select: { id: true, status: true, confidence: true, output: true, error: true, reviewedAt: true },
        },
      },
    })

    return ok(
      documents.map((d) => ({
        id: d.id,
        type: d.type,
        fileName: d.fileName,
        fileKey: d.fileKey,
        status: d.status,
        createdAt: d.createdAt,
        extraction: d.extraction
          ? {
              id: d.extraction.id,
              status: d.extraction.status,
              confidence: d.extraction.confidence,
              fields:
                d.extraction.output && typeof d.extraction.output === 'object'
                  ? ((d.extraction.output as Record<string, unknown>).fields as Record<string, unknown>) ?? null
                  : null,
              summary:
                d.extraction.output && typeof d.extraction.output === 'object'
                  ? ((d.extraction.output as Record<string, unknown>).summary as string) ?? null
                  : null,
              error: d.extraction.error,
              reviewedAt: d.extraction.reviewedAt,
            }
          : null,
      })),
    )
  } catch (error) {
    return fail(error)
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('ADMIN', 'CARRIER')
    const { id } = await params
    const form = await req.formData()

    const type = String(form.get('type') ?? '')
    if (!DOC_TYPES.has(type as ShipmentDocType)) {
      throw ApiError.badRequest('Invalid document type — expected BOL, INVOICE, RATE_CONFIRMATION, POD or OTHER')
    }

    const file = form.get('file')
    if (!(file instanceof File)) throw ApiError.badRequest('Missing "file" field in multipart form')

    const shipment = await db.shipment.findUnique({
      where: { id },
      select: { id: true, number: true, status: true, customerId: true, carrierId: true, carrierRate: true },
    })
    if (!shipment) throw ApiError.notFound('Shipment not found')
    if (shipment.status === 'CANCELLED') throw ApiError.conflict('Cancelled shipments accept no documents')
    if (user.role === 'CARRIER' && shipment.carrierId !== user.carrierId) throw ApiError.forbidden()

    let stored
    try {
      stored = await saveUpload({ folder: 'shipment-docs', file })
    } catch (err) {
      if (err instanceof UploadError) throw ApiError.unprocessable(err.message)
      throw err
    }

    // POD filing: an accepted POD upload on a shipment that is at delivery
    // (or already delivered) closes the loop. Filing a POD means the freight
    // was delivered, so the lifecycle walks AT_DELIVERY → DELIVERED →
    // POD_RECEIVED (each with its own auditable event) in one transaction.
    const filesPod = type === 'POD' && (shipment.status === 'AT_DELIVERY' || shipment.status === 'DELIVERED')

    const created = await db.$transaction(async (tx) => {
      let settlement: AccruedSettlement | null = null
      const document = await tx.shipmentDocument.create({
        data: {
          shipmentId: shipment.id,
          type: type as ShipmentDocType,
          fileName: stored.fileName,
          fileKey: stored.fileKey,
          status: 'UPLOADED',
          uploadedById: user.sub,
        },
      })
      await tx.extraction.create({
        data: { documentId: document.id, engine: 'ai-vision', status: 'PENDING' },
      })
      if (filesPod) {
        if (shipment.status === 'AT_DELIVERY') {
          await tx.shipmentEvent.create({
            data: {
              shipmentId: shipment.id,
              type: 'STATUS_CHANGED',
              description: EVENT_DESCRIPTIONS.DELIVERED!,
              actorId: user.sub,
              actorRole: user.role,
              metadata: { from: 'AT_DELIVERY', to: 'DELIVERED', via: 'pod-filing' } as never,
            },
          })
        }
        await tx.shipmentEvent.create({
          data: {
            shipmentId: shipment.id,
            type: 'STATUS_CHANGED',
            description: EVENT_DESCRIPTIONS.POD_RECEIVED!,
            actorId: user.sub,
            actorRole: user.role,
            metadata: {
              from: shipment.status === 'AT_DELIVERY' ? 'DELIVERED' : shipment.status,
              to: 'POD_RECEIVED',
              documentId: document.id,
              fileName: stored.fileName,
            } as never,
          },
        })
        await tx.shipment.update({
          where: { id: shipment.id },
          data: { status: 'POD_RECEIVED', deliveredAt: new Date(), podReceivedAt: new Date() },
        })
        // Freight landed: accrue the carrier payout exactly once (idempotent).
        settlement = await accrueSettlement(tx, shipment)
      }
      return { document, settlement }
    })

    // Kick off AI extraction exactly once per document.
    await enqueue({
      type: 'extraction.run',
      payload: { documentId: created.document.id },
      maxAttempts: 2,
      idempotencyKey: `extraction:${created.document.id}`,
    })

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'shipment.document.upload',
      entityType: 'ShipmentDocument',
      entityId: created.document.id,
      metadata: {
        shipmentId: shipment.id,
        shipmentNumber: shipment.number,
        type,
        fileName: stored.fileName,
        podFiled: filesPod,
        settlementNumber: created.settlement?.number ?? null,
      },
    })

    if (filesPod) {
      await enqueue({
        type: 'notification.send',
        payload: {
          adminBroadcast: true,
          title: `POD filed — ${shipment.number}`,
          body: `Proof of delivery "${stored.fileName}" was uploaded and ${shipment.number} is now POD_RECEIVED.${created.settlement ? ` Payout ${created.settlement.number} accrued for the carrier.` : ''}`,
          level: 'SUCCESS',
          metadata: { shipmentId: shipment.id, documentId: created.document.id },
        },
        idempotencyKey: `pod-admin:${created.document.id}`,
      })
      // Notifications target users, not the customer record — resolve the
      // customer's active portal users and notify each.
      const customerUsers = await db.user.findMany({
        where: { customerId: shipment.customerId, isActive: true, role: 'CUSTOMER' },
        select: { id: true },
      })
      for (const u of customerUsers) {
        await enqueue({
          type: 'notification.send',
          payload: {
            userId: u.id,
            title: `POD received — ${shipment.number}`,
            body: `Proof of delivery for shipment ${shipment.number} has been filed. The shipment is complete.`,
            level: 'SUCCESS',
            metadata: { shipmentId: shipment.id },
          },
          idempotencyKey: `pod-customer:${created.document.id}:${u.id}`,
        })
      }
      if (created.settlement) {
        const carrierUsers = await db.user.findMany({
          where: { carrierId: shipment.carrierId, isActive: true, role: 'CARRIER' },
          select: { id: true },
        })
        for (const u of carrierUsers) {
          await enqueue({
            type: 'notification.send',
            payload: {
              userId: u.id,
              title: `Payout accrued — ${shipment.number}`,
              body: `Settlement ${created.settlement.number} for shipment ${shipment.number} is pending — $${Number(created.settlement.amount).toLocaleString()} awaits ops payment.`,
              level: 'SUCCESS',
              metadata: { shipmentId: shipment.id, settlementId: created.settlement.id },
            },
            idempotencyKey: `settlement-accrued:${created.settlement.id}:${u.id}`,
          })
        }
      }
    }

    return ok(
      {
        id: created.document.id,
        type: created.document.type,
        fileName: created.document.fileName,
        status: created.document.status,
        podFiled: filesPod,
        settlementAccrued: created.settlement?.number ?? null,
      },
      undefined,
      201,
    )
  } catch (error) {
    // Persist the failure for ops diagnostics (readable from the shared DB
    // even when the runtime's stdout logs are not immediately accessible).
    const message = error instanceof Error ? error.message : String(error)
    await audit({
      action: 'shipment.document.upload.error',
      entityType: 'ShipmentDocument',
      entityId: 'upload-failed',
      metadata: { message: message.slice(0, 500) },
    }).catch(() => {})
    return fail(error)
  }
}
