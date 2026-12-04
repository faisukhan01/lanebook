import { NextRequest } from 'next/server'
import { ok, fail, ApiError } from '@/lib/api/response'
import { verifyTrackingSignature } from '@/lib/webhooks/signing'
import { ingestTrackingEvents, type TrackingEventInput } from '@/lib/webhooks/ingest'
import { trackingIngestSchema } from '@/lib/domain/schemas'

/**
 * POST /api/v1/webhooks/tracking — public GPS ingest endpoint.
 *
 * Transport security (no session auth — this is the device-gateway contract):
 *   - HMAC-SHA256 over "<timestamp>.<rawBody>" in X-Lanebook-Signature
 *   - timestamp bound via X-Lanebook-Timestamp (±5 min replay window)
 *   - idempotency by device eventId; per-shipment seq when provided
 *
 * Always answers 200 with a per-event report (except auth/validation
 * failures) so device gateways can retry individual failures without
 * double-delivering the batch.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()

    const check = verifyTrackingSignature(rawBody, req.headers)
    if (!check.ok) {
      throw ApiError.unauthorized(`Webhook signature rejected: ${check.reason}`)
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(rawBody)
    } catch {
      throw ApiError.badRequest('Malformed JSON body')
    }

    const parsed = trackingIngestSchema.safeParse(parsedJson)
    if (!parsed.success) {
      throw ApiError.unprocessable(
        `Invalid tracking payload: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      )
    }

    const report = await ingestTrackingEvents(parsed.data.events as TrackingEventInput[])
    return ok(report)
  } catch (error) {
    return fail(error)
  }
}
