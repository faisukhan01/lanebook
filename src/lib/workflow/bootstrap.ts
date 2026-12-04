import { db } from '@/lib/db'
import { registerHandler, enqueue } from '@/lib/workflow/engine'
import { processJobs, processOutbox } from '@/lib/workflow/engine'
import { outboundDeliveryHeaders } from '@/lib/webhooks/signing'

/**
 * Workflow engine bootstrap.
 * Registers all job handlers and starts a periodic worker tick so background
 * jobs (notifications, scheduled compliance scans, future extraction/webhook
 * pipelines) run without blocking request handling. Single-init guarded.
 */

const globalForEngine = globalThis as unknown as { __lanebookEngineStarted?: boolean }

const INSURANCE_WARNING_DAYS = 14
const DAY_MS = 86_400_000

/** YYYY-MM-DD key so the daily scan is enqueued at-most-once per calendar day. */
function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function startEngine() {
  if (globalForEngine.__lanebookEngineStarted) return
  globalForEngine.__lanebookEngineStarted = true

  registerHandler('notification.send', async (payload) => {
    const title = String(payload.title ?? '')
    const body = String(payload.body ?? '')
    const level = (payload.level as 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR') ?? 'INFO'
    if (!title) throw new Error('notification.send requires a title')

    // Admin broadcast: fan out to every active ops user.
    const targets =
      payload.adminBroadcast
        ? (await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })).map((u) => u.id)
        : [String(payload.userId ?? '')]

    const rows = targets
      .filter((userId) => userId.length > 0)
      .map((userId) => ({ userId, title, body, level, metadata: (payload.metadata as never) ?? undefined }))
    if (rows.length === 0) throw new Error('notification.send resolved to zero recipients')

    await db.notification.createMany({ data: rows })
  })

  /**
   * Outbound webhook delivery: POST the signed payload to a subscribed
   * endpoint. Retries/backoff are provided by the engine (8 attempts,
   * exponential with jitter); after exhaustion the delivery is dead-lettered
   * so ops can inspect and replay it from the admin console.
   */
  registerHandler('webhook.deliver', async (payload, job) => {
    const deliveryId = String(payload.deliveryId ?? '')
    const delivery = await db.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: { select: { id: true, url: true, secret: true, active: true, label: true } } },
    })
    if (!delivery) throw new Error(`webhook.deliver: delivery ${deliveryId} not found`)

    if (!delivery.endpoint.active) {
      await db.webhookDelivery.update({
        where: { id: delivery.id },
        data: { status: 'DEAD', lastError: 'Endpoint deactivated', attempts: { increment: 0 } },
      })
      return
    }

    const body = JSON.stringify(delivery.payload)
    const headers = outboundDeliveryHeaders({
      secret: delivery.endpoint.secret,
      body,
      eventType: delivery.eventType,
      deliveryId: delivery.id,
    })

    try {
      const response = await fetch(delivery.endpoint.url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) {
        throw new Error(`Endpoint responded ${response.status} ${response.statusText}`)
      }
      await db.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'DELIVERED',
          responseStatus: response.status,
          lastError: null,
          deliveredAt: new Date(),
          attempts: { increment: 1 },
        },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const exhausted = job.attempts >= job.maxAttempts
      await db.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: exhausted ? 'DEAD' : 'PENDING',
          lastError: message.slice(0, 300),
          responseStatus: null,
          attempts: { increment: 1 },
        },
      })
      throw error
    }
  })

  /**
   * Daily compliance scan: flags approved carriers whose insurance expires
   * within 14 days (WARNING) or has already lapsed (ERROR). Self-reschedules
   * the next day's run — idempotency keys guarantee one scan per day.
   */
  registerHandler('insurance.expiryScan', async () => {
    const now = new Date()
    const horizon = new Date(now.getTime() + INSURANCE_WARNING_DAYS * DAY_MS)

    const carriers = await db.carrier.findMany({
      where: { status: 'APPROVED', insuranceExpiry: { not: null, lte: horizon } },
      select: { id: true, legalName: true, mcNumber: true, insuranceExpiry: true },
    })

    for (const c of carriers) {
      const expiry = c.insuranceExpiry as Date
      const expired = expiry.getTime() <= now.getTime()
      const days = Math.ceil((expiry.getTime() - now.getTime()) / DAY_MS)
      await enqueue({
        type: 'notification.send',
        payload: {
          adminBroadcast: true,
          title: expired ? `Insurance lapsed — ${c.legalName}` : `Insurance expiring — ${c.legalName}`,
          body: expired
            ? `Insurance certificate for ${c.legalName} (MC ${c.mcNumber}) expired ${Math.abs(days)} day(s) ago on ${expiry.toISOString().slice(0, 10)}. Suspend or update the carrier before dispatching new freight.`
            : `Insurance for ${c.legalName} (MC ${c.mcNumber}) expires in ${days} day(s) — request an updated certificate.`,
          level: expired ? 'ERROR' : 'WARNING',
          metadata: { carrierId: c.id, insuranceExpiry: expiry.toISOString() },
        },
        idempotencyKey: `insurance-warning:${c.id}:${expiry.toISOString().slice(0, 10)}`,
      })
    }

    // Schedule tomorrow's scan (unique key prevents duplicates across restarts).
    const tomorrow = new Date(now.getTime() + DAY_MS)
    await enqueue({
      type: 'insurance.expiryScan',
      payload: {},
      runAt: new Date(tomorrow.setUTCHours(2, 0, 0, 0)),
      idempotencyKey: `insurance-scan:${dayKey(tomorrow)}`,
    })
  })

  // Seed today's scan on boot; the tick picks it up within seconds.
  enqueue({
    type: 'insurance.expiryScan',
    payload: {},
    idempotencyKey: `insurance-scan:${dayKey(new Date())}`,
  }).catch((error) => console.error('[lanebook:engine] boot scan enqueue failed', error))

  const tick = async () => {
    try {
      await processOutbox()
      await processJobs()
    } catch (error) {
      console.error('[lanebook:engine] tick failed', error)
    }
  }

  void tick()
  setInterval(tick, 15_000).unref?.()
}

export { enqueue }
