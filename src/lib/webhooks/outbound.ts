import { db } from '@/lib/db'
import { enqueue } from '@/lib/workflow/engine'

/**
 * Outbound webhook fan-out.
 * ─────────────────────────
 * Domain events (tracking pings, lifecycle changes) are fanned out to every
 * active WebhookEndpoint subscribed to the event type ("*" = all). Each
 * delivery gets its own durable Job (`webhook.deliver`) so retries, backoff
 * and dead-lettering are handled by the workflow engine.
 */

export type WebhookEventType = 'tracking.ping' | 'shipment.status.changed' | 'shipment.created' | 'rate.accepted'

export const WEBHOOK_EVENT_TYPES: WebhookEventType[] = [
  'tracking.ping',
  'shipment.status.changed',
  'shipment.created',
  'rate.accepted',
]

export function generateEndpointSecret(): string {
  const bytes = Buffer.from(crypto.getRandomValues(new Uint8Array(24)))
  return `whsec_${bytes.toString('hex')}`
}

export async function dispatchWebhookEvent(params: {
  eventType: WebhookEventType
  shipmentId?: string
  payload: Record<string, unknown>
}): Promise<{ endpointCount: number }> {
  const endpoints = await db.webhookEndpoint.findMany({
    where: { active: true, OR: [{ events: { has: params.eventType } }, { events: { has: '*' } }] },
    select: { id: true },
  })

  for (const endpoint of endpoints) {
    const delivery = await db.webhookDelivery.create({
      data: {
        endpointId: endpoint.id,
        eventType: params.eventType,
        shipmentId: params.shipmentId,
        payload: {
          event: params.eventType,
          sentAt: new Date().toISOString(),
          data: params.payload,
        } as never,
      },
    })
    await enqueue({
      type: 'webhook.deliver',
      payload: { deliveryId: delivery.id },
      priority: 4,
      maxAttempts: 8,
      idempotencyKey: `wh-delivery:${delivery.id}`,
    })
  }
  return { endpointCount: endpoints.length }
}
