import crypto from 'node:crypto'

/**
 * Lanebook webhook signing & verification.
 * ───────────────────────────────────────────────
 * All webhook traffic (inbound device pings and outbound event deliveries)
 * is authenticated with HMAC-SHA256 over the raw body, bound to a timestamp
 * to defeat replay attacks.

 * Signature format:  `sha256=<hex hmac of "<timestamp>.<rawBody>">`
 * Inbound headers:
 *   X-Lanebook-Signature: sha256=<hex>
 *   X-Lanebook-Timestamp: <unix seconds>
 * Outbound headers additionally carry:
 *   X-Lanebook-Event:    <event type>
 *   X-Lanebook-Delivery: <delivery id>
 */

export const TRACKING_WEBHOOK_PATH = '/api/v1/webhooks/tracking'

/** Inbound device-gateway secret (devices/gateways authenticate with this). */
export function trackingWebhookSecret(): string {
  return process.env.WEBHOOK_SIGNING_SECRET || 'lanebook-dev-tracking-secret'
}

/** Replay tolerance for inbound signed requests. */
const REPLAY_WINDOW_SECONDS = 300

export function signPayload(secret: string, timestamp: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export type SignatureCheck =
  | { ok: true }
  | { ok: false; reason: 'missing_signature' | 'bad_format' | 'bad_timestamp' | 'replay' | 'mismatch' }

/** Verify an inbound signed request against the tracking webhook secret. */
export function verifyTrackingSignature(rawBody: string, headers: Headers): SignatureCheck {
  const sigHeader = headers.get('x-lanebook-signature')
  const tsHeader = headers.get('x-lanebook-timestamp')
  if (!sigHeader || !tsHeader) return { ok: false, reason: 'missing_signature' }

  const match = /^sha256=([0-9a-fA-F]{64})$/.exec(sigHeader)
  if (!match) return { ok: false, reason: 'bad_format' }
  const signature = match[1]

  const ts = Number.parseInt(tsHeader, 10)
  if (!Number.isFinite(ts)) return { ok: false, reason: 'bad_timestamp' }
  const now = Math.floor(Date.now() / 1000)
  if (Math.abs(now - ts) > REPLAY_WINDOW_SECONDS) return { ok: false, reason: 'replay' }

  const expected = signPayload(trackingWebhookSecret(), tsHeader, rawBody)
  if (!timingSafeEqualHex(signature, expected)) return { ok: false, reason: 'mismatch' }
  return { ok: true }
}

/** Build the signed headers for an outbound webhook delivery. */
export function outboundDeliveryHeaders(params: {
  secret: string
  body: string
  eventType: string
  deliveryId: string
}): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000))
  return {
    'Content-Type': 'application/json',
    'User-Agent': 'Lanebook-Webhooks/1.0',
    'X-Lanebook-Event': params.eventType,
    'X-Lanebook-Delivery': params.deliveryId,
    'X-Lanebook-Timestamp': timestamp,
    'X-Lanebook-Signature': `sha256=${signPayload(params.secret, timestamp, params.body)}`,
  }
}

/** Helper for trusted internal senders (device simulator tooling). */
export function trackingIngestHeaders(body: string): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000))
  return {
    'Content-Type': 'application/json',
    'X-Lanebook-Timestamp': timestamp,
    'X-Lanebook-Signature': `sha256=${signPayload(trackingWebhookSecret(), timestamp, body)}`,
  }
}
