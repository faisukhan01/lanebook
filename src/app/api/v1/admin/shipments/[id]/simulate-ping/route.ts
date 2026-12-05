import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { ingestTrackingEvents, distanceKm, type TrackingEventInput } from '@/lib/webhooks/ingest'
import { lookupCity } from '@/lib/geo/cities'

type Params = { params: Promise<{ id: string }> }

/** Resolve coordinates for a shipment endpoint, preferring stored lat/lng. */
async function resolveCoord(node: { city?: string; state?: string; lat?: number; lng?: number }) {
  if (node?.lat != null && node?.lng != null) return { lat: node.lat, lng: node.lng }
  const hit = lookupCity(node?.city, node?.state)
  return hit ? { lat: hit.lat, lng: hit.lng } : null
}

/**
 * POST /api/v1/admin/shipments/:id/simulate-ping — dev/demo control.
 *
 * Generates a plausible next device ping for the shipment, advancing a
 * fraction of the remaining route toward the destination with jitter, then
 * ingests it through the SAME pipeline as the public webhook (idempotency,
 * sequence, lifecycle automation, outbound fan-out).
 *
 * This is an internal ops tool — real devices hit /api/v1/webhooks/tracking.
 */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    await requireRole('ADMIN')
    const { id } = await params

    const shipment = await db.shipment.findUnique({
      where: { id },
      select: {
        id: true,
        number: true,
        status: true,
        origin: true,
        destination: true,
        _count: { select: { pings: true } },
      },
    })
    if (!shipment) throw ApiError.notFound('Shipment not found')
    if (['BOOKED', 'CANCELLED', 'POD_RECEIVED'].includes(shipment.status)) {
      throw ApiError.conflict(`Cannot simulate device pings while shipment is ${shipment.status} — carrier must be dispatched first`)
    }

    const originNode = shipment.origin as { city?: string; state?: string; lat?: number; lng?: number }
    const destNode = shipment.destination as { city?: string; state?: string; lat?: number; lng?: number }
    const origin = await resolveCoord(originNode)
    const dest = await resolveCoord(destNode)
    if (!origin || !dest) {
      throw ApiError.unprocessable('Shipment route cities are not in the demo geocode table — cannot simulate a route')
    }

    // Backfill resolved coordinates into the shipment route so future
    // simulations (and the map) start from precise data.
    await db.shipment.update({
      where: { id: shipment.id },
      data: {
        origin: { ...originNode, lat: origin.lat, lng: origin.lng },
        destination: { ...destNode, lat: dest.lat, lng: dest.lng },
      },
    })

    // Position along the route: existing pings advance the cursor; otherwise
    // start just past the origin. First simulated ping from a DISPATCHED load
    // doubles as the pickup check-in.
    const progress = Math.min(0.92, shipment._count.pings > 0 ? 0.12 + shipment._count.pings * 0.12 : 0.04)
    const jitter = () => (Math.random() - 0.5) * 0.04
    const lat = origin.lat + (dest.lat - origin.lat) * progress + jitter()
    const lng = origin.lng + (dest.lng - origin.lng) * progress + jitter()

    const remainingKm = distanceKm(lat, lng, dest.lat, dest.lng)
    const speed = remainingKm < 8 ? 12 + Math.random() * 10 : 78 + Math.random() * 34 // slow down near the dock

    const event: TrackingEventInput = {
      eventId: `sim-${shipment.id}-${shipment._count.pings + 1}-${Date.now().toString(36)}`,
      shipmentNumber: shipment.number,
      deviceId: 'SIM-ELD-0001',
      lat,
      lng,
      speedKph: Math.round(speed),
      headingDeg: Math.round(((Math.atan2(dest.lng - lng, dest.lat - lat) * 180) / Math.PI + 360) % 360),
      recordedAt: new Date().toISOString(),
    }

    const report = await ingestTrackingEvents([event])
    return ok({
      simulated: true,
      shipment: shipment.number,
      position: { lat, lng, remainingKm: Math.round(remainingKm) },
      ingest: report,
    })
  } catch (error) {
    return fail(error)
  }
}
