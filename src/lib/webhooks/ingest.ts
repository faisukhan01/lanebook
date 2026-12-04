import { db } from '@/lib/db'
import type { Prisma, ShipmentStatus } from '@prisma/client'
import { dispatchWebhookEvent } from '@/lib/webhooks/outbound'
import { lookupCity } from '@/lib/geo/cities'

/**
 * Tracking ping ingestion.
 * ─────────────────────────────
 * Core contract honored for every event, regardless of transport (public
 * webhook route or internal simulation):
 *  - idempotent by device eventId  → "duplicate" is never an error
 *  - per-shipment monotonic seq    → "stale_seq" rejects late re-sends
 *  - position write + TRACKING_PING audit event in one transaction
 *  - lifecycle automation:
 *      first ping on a DISPATCHED load  → auto-advance to IN_TRANSIT
 *      geofence arrival at destination  → auto-advance to AT_DELIVERY
 *  - outbound fan-out to subscribed webhook endpoints
 */

export interface TrackingEventInput {
  eventId: string
  shipmentNumber: string
  deviceId: string
  lat: number
  lng: number
  speedKph?: number
  headingDeg?: number
  seq?: number
  recordedAt?: string
}

export type TrackingEventResult = {
  eventId: string
  result: 'stored' | 'duplicate' | 'stale_seq' | 'unknown_shipment'
  pingId?: string
  statusChanged?: ShipmentStatus
}

export type TrackingIngestReport = {
  accepted: number
  duplicates: number
  stale: number
  unknown: number
  results: TrackingEventResult[]
}

/** Haversine distance in kilometers. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371
  const dLat = ((bLat - aLat) * Math.PI) / 180
  const dLng = ((bLng - aLng) * Math.PI) / 180
  const lat1 = (aLat * Math.PI) / 180
  const lat2 = (bLat * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Arrival geofence radius around the destination coordinate. */
const ARRIVAL_RADIUS_KM = 5

async function notifyLifecycle(params: {
  shipmentId: string
  shipmentNumber: string
  title: string
  body: string
  level: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR'
  idempotencyKey: string
}) {
  const { enqueue } = await import('@/lib/workflow/engine')
  await enqueue({
    type: 'notification.send',
    payload: {
      adminBroadcast: true,
      title: params.title,
      body: params.body,
      level: params.level,
      metadata: { shipmentId: params.shipmentId },
    },
    idempotencyKey: `${params.idempotencyKey}:admin`,
  })
  const customerUsers = await db.user.findMany({
    where: { isActive: true, customerId: { not: null }, customer: { shipments: { some: { id: params.shipmentId } } } },
    select: { id: true },
  })
  for (const u of customerUsers) {
    await enqueue({
      type: 'notification.send',
      payload: { userId: u.id, title: params.title, body: params.body, level: params.level, metadata: { shipmentId: params.shipmentId } },
      idempotencyKey: `${params.idempotencyKey}:cust:${u.id}`,
    })
  }
}

export async function ingestTrackingEvents(events: TrackingEventInput[]): Promise<TrackingIngestReport> {
  const report: TrackingIngestReport = { accepted: 0, duplicates: 0, stale: 0, unknown: 0, results: [] }

  // Resolve all referenced shipments up front (dedup by shipmentNumber).
  const numbers = [...new Set(events.map((e) => e.shipmentNumber))]
  const shipments = await db.shipment.findMany({
    where: { number: { in: numbers } },
    select: { id: true, number: true, status: true, origin: true, destination: true, currentLat: true, currentLng: true },
  })
  const byNumber = new Map(shipments.map((s) => [s.number, s]))

  for (const event of events) {
    const shipment = byNumber.get(event.shipmentNumber)
    if (!shipment) {
      report.unknown++
      report.results.push({ eventId: event.eventId, result: 'unknown_shipment' })
      continue
    }

    // Idempotency: eventId is globally unique — a P2002 on insert means the
    // device (or a network retry) already delivered this event.
    const exists = await db.trackingPing.findUnique({ where: { eventId: event.eventId }, select: { id: true } })
    if (exists) {
      report.duplicates++
      report.results.push({ eventId: event.eventId, result: 'duplicate', pingId: exists.id })
      continue
    }

    // Per-shipment sequence: strictly monotonic when the device supplies seq.
    if (typeof event.seq === 'number') {
      const last = await db.trackingPing.findFirst({
        where: { shipmentId: shipment.id, seq: { not: null } },
        orderBy: { seq: 'desc' },
        select: { seq: true },
      })
      if (last?.seq != null && event.seq <= last.seq) {
        report.stale++
        report.results.push({ eventId: event.eventId, result: 'stale_seq' })
        continue
      }
    }

    const recordedAt = event.recordedAt ? new Date(event.recordedAt) : new Date()
    if (Number.isNaN(recordedAt.getTime())) {
      report.results.push({ eventId: event.eventId, result: 'unknown_shipment' })
      continue
    }

    // Lifecycle automation — decide before the write so it commits atomically.
    const destNode = shipment.destination as { lat?: number; lng?: number; city?: string; state?: string }
    let dest: { lat: number; lng: number } | null =
      destNode?.lat != null && destNode?.lng != null ? { lat: destNode.lat, lng: destNode.lng } : null

    // Geocode fallback: routes seeded without coordinates still get geofence
    // detection; resolved coords are persisted so later pings skip the lookup.
    if (!dest && lookupCity(destNode?.city, destNode?.state)) {
      const hit = lookupCity(destNode?.city, destNode?.state)!
      dest = { lat: hit.lat, lng: hit.lng }
      await db.shipment.update({
        where: { id: shipment.id },
        data: { destination: { ...destNode, lat: dest.lat, lng: dest.lng } },
      })
    }

    let statusChanged: ShipmentStatus | undefined
    const description = `GPS ping recorded — ${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}${event.speedKph != null ? ` · ${Math.round(event.speedKph)} km/h` : ''}`
    const newEvents: Array<{ type: 'TRACKING_PING' | 'STATUS_CHANGED' | 'GEO_FENCE_ARRIVAL'; description: string; metadata: Prisma.InputJsonValue }> = [
      {
        type: 'TRACKING_PING',
        description,
        metadata: { deviceId: event.deviceId, lat: event.lat, lng: event.lng, speedKph: event.speedKph ?? null, seq: event.seq ?? null },
      },
    ]

    const arrived = dest != null && distanceKm(event.lat, event.lng, dest.lat, dest.lng) <= ARRIVAL_RADIUS_KM

    if (shipment.status === 'DISPATCHED') {
      statusChanged = 'IN_TRANSIT'
      newEvents.push({ type: 'STATUS_CHANGED', description: 'Carrier checked in at pickup — shipment in transit (auto-detected from GPS)', metadata: { via: 'gps-ingest', pingEventId: event.eventId } })
    } else if (shipment.status === 'IN_TRANSIT' && arrived) {
      statusChanged = 'AT_DELIVERY'
      newEvents.push({
        type: 'GEO_FENCE_ARRIVAL',
        description: `Geofence arrival — device entered the ${dest?.city ?? 'delivery'} delivery radius (≤${ARRIVAL_RADIUS_KM} km)`,
        metadata: { via: 'gps-ingest', radiusKm: ARRIVAL_RADIUS_KM },
      })
      newEvents.push({ type: 'STATUS_CHANGED', description: 'Shipment arrived at delivery location (geofence detected)', metadata: { via: 'gps-ingest' } })
    }

    const ping = await db.$transaction(async (tx) => {
      const created = await tx.trackingPing.create({
        data: {
          shipmentId: shipment.id,
          eventId: event.eventId,
          deviceId: event.deviceId,
          lat: event.lat,
          lng: event.lng,
          speedKph: event.speedKph,
          headingDeg: event.headingDeg,
          seq: event.seq,
          recordedAt,
        },
      })
      await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          currentLat: event.lat,
          currentLng: event.lng,
          lastPingAt: recordedAt,
          ...(statusChanged ? { status: statusChanged } : {}),
        },
      })
      await tx.shipmentEvent.createMany({
        data: newEvents.map((e) => ({ shipmentId: shipment.id, type: e.type, description: e.description, metadata: e.metadata, actorRole: 'ADMIN' as const })),
      })
      return created
    })

    report.accepted++
    report.results.push({ eventId: event.eventId, result: 'stored', pingId: ping.id, statusChanged })

    // Outbound fan-out (best-effort, enqueued transactionally outside the ping tx).
    await dispatchWebhookEvent({
      eventType: 'tracking.ping',
      shipmentId: shipment.id,
      payload: {
        shipmentNumber: shipment.number,
        eventId: event.eventId,
        deviceId: event.deviceId,
        lat: event.lat,
        lng: event.lng,
        speedKph: event.speedKph ?? null,
        recordedAt: recordedAt.toISOString(),
      },
    })
    if (statusChanged) {
      await dispatchWebhookEvent({
        eventType: 'shipment.status.changed',
        shipmentId: shipment.id,
        payload: {
          shipmentNumber: shipment.number,
          previousStatus: shipment.status,
          newStatus: statusChanged,
          detectedBy: 'gps-ingest',
          at: new Date().toISOString(),
        },
      })
      if (statusChanged === 'IN_TRANSIT') {
        await notifyLifecycle({
          shipmentId: shipment.id,
          shipmentNumber: shipment.number,
          title: `Freight picked up — ${shipment.number}`,
          body: `GPS device ${event.deviceId} checked in at the origin — ${shipment.number} is now in transit.`,
          level: 'INFO',
          idempotencyKey: `gps-pickup:${shipment.id}`,
        })
      } else if (statusChanged === 'AT_DELIVERY') {
        await notifyLifecycle({
          shipmentId: shipment.id,
          shipmentNumber: shipment.number,
          title: `Arrived at destination — ${shipment.number}`,
          body: `Geofence detected arrival in ${dest?.city ?? 'the delivery area'} — confirm delivery and file POD.`,
          level: 'SUCCESS',
          idempotencyKey: `gps-arrival:${shipment.id}`,
        })
      }
    }
  }

  return report
}
