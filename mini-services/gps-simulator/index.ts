/**
 * Lanebook GPS Device Gateway Simulator
 * ─────────────────────────────────────
 * Stands in for a real telematics provider (Samsara / Motive style):
 *  1. Simulates device fleets driving seeded lanes and POSTs signed pings to
 *     the Lanebook tracking webhook (same contract as production devices).
 *  2. Acts as the demo CUSTOMER endpoint (`/webhook-receiver`) that receives
 *     Lanebook's outbound webhook deliveries — proving the signed fan-out.
 *  3. `POST /selftest` exercises every ingest guard (bad signature, replay,
 *     duplicate eventId, stale seq) so the security model is demoable.
 *
 * Port: 3031 (dev only, reached through the Caddy gateway ?XTransformPort=3031)
 */

import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'

const PORT = 3031
const LANEBOOK_BASE = 'http://localhost:3000'

// ── config ───────────────────────────────────────────────────────────────────

function readProjectEnv(key: string, fallback = ''): string {
  // Look for the project .env both relative to this file (repo checkouts)
  // and at the sandbox's absolute path (dev preview environments).
  const candidates = [new URL('../../.env', import.meta.url).pathname, '/home/z/my-project/.env']
  for (const p of candidates) {
    try {
      const content = readFileSync(p, 'utf8')
      for (const line of content.split('\n')) {
        const m = /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim())
        if (m && m[1] === key) return m[2]
      }
    } catch {}
  }
  return fallback
}

const TRACKING_SECRET = readProjectEnv('WEBHOOK_SIGNING_SECRET', 'lanebook-dev-tracking-secret')
const RECEIVER_SECRET = readProjectEnv('DEMO_RECEIVER_SECRET', 'whsec_demo_receiver_9f3ac2b1')

// ── geo table (mirrors src/lib/geo/cities.ts) ────────────────────────────────

const CITY: Record<string, { lat: number; lng: number }> = {
  'tracy,ca': { lat: 37.7397, lng: -121.4252 },
  'las vegas,nv': { lat: 36.084, lng: -115.2211 },
  'stockton,ca': { lat: 37.9577, lng: -121.2908 },
  'salt lake city,ut': { lat: 40.7608, lng: -111.891 },
  'sacramento,ca': { lat: 38.5816, lng: -121.4944 },
  'boise,id': { lat: 43.615, lng: -116.2023 },
  'fresno,ca': { lat: 36.7378, lng: -119.7871 },
  'reno,nv': { lat: 39.5296, lng: -119.8138 },
  'oakland,ca': { lat: 37.8044, lng: -122.2711 },
  'phoenix,az': { lat: 33.4484, lng: -112.074 },
  'modesto,ca': { lat: 37.6391, lng: -120.9969 },
  'los angeles,ca': { lat: 33.948, lng: -118.272 },
  'long beach,ca': { lat: 33.7701, lng: -118.1937 },
  'omaha,ne': { lat: 41.2565, lng: -95.9345 },
}

function coord(city?: string, state?: string) {
  return CITY[`${(city ?? '').toLowerCase()},${(state ?? '').toLowerCase()}`] ?? null
}

// ── signing ──────────────────────────────────────────────────────────────────

function sign(secret: string, timestamp: string, body: string) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
}

// ── simulation state ─────────────────────────────────────────────────────────

interface Simulation {
  shipmentNumber: string
  deviceId: string
  origin: { lat: number; lng: number; label: string }
  dest: { lat: number; lng: number; label: string }
  intervalMs: number
  seq: number
  step: number
  maxSteps: number
  timer: ReturnType<typeof setInterval> | null
  startedAt: string
  lastResult?: string
  log: string[]
}

const globalSim = globalThis as unknown as { __lanebookSims?: Map<string, Simulation> }
const sims = globalSim.__lanebookSims ?? new Map<string, Simulation>()
globalSim.__lanebookSims = sims

const received: Array<Record<string, unknown>> = globalThis.__lanebookReceived as never ?? []
;(globalThis as unknown as { __lanebookReceived?: unknown }).__lanebookReceived = received

function pushLog(sim: Simulation, line: string) {
  sim.log.unshift(`[${new Date().toISOString().slice(11, 19)}] ${line}`)
  if (sim.log.length > 12) sim.log.pop()
}

async function sendPing(sim: Simulation, overrides?: Partial<{ eventId: string; seq: number; tamper: boolean; oldTs: boolean }>) {
  sim.seq = overrides?.seq ?? sim.seq + 1
  const progress = Math.min(1, sim.step * (1 / Math.max(sim.maxSteps, 1)))
  const jitter = () => (Math.random() - 0.5) * 0.05
  const lat = sim.origin.lat + (sim.dest.lat - sim.origin.lat) * progress + jitter()
  const lng = sim.origin.lng + (sim.dest.lng - sim.origin.lng) * progress + jitter()
  const remaining = Math.hypot(sim.dest.lat - lat, sim.dest.lng - lng) * 111
  const speed = remaining < 8 ? 14 : 72 + Math.random() * 40

  const body = JSON.stringify({
    events: [
      {
        eventId: overrides?.eventId ?? `dev-${sim.deviceId}-${sim.shipmentNumber}-${sim.seq}`,
        shipmentNumber: sim.shipmentNumber,
        deviceId: sim.deviceId,
        lat,
        lng,
        speedKph: Math.round(speed),
        headingDeg: Math.round(((Math.atan2(sim.dest.lng - lng, sim.dest.lat - lat) * 180) / Math.PI + 360) % 360),
        seq: sim.seq,
        recordedAt: new Date().toISOString(),
      },
    ],
  })

  const ts = overrides?.oldTs ? String(Math.floor(Date.now() / 1000) - 3600) : String(Math.floor(Date.now() / 1000))
  let sig = sign(TRACKING_SECRET, ts, body)
  if (overrides?.tamper) sig = '0'.repeat(64)

  try {
    const res = await fetch(`${LANEBOOK_BASE}/api/v1/webhooks/tracking`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Lanebook-Timestamp': ts,
        'X-Lanebook-Signature': `sha256=${sig}`,
      },
      body,
    })
    const json = (await res.json()) as { ok?: boolean; data?: { results?: Array<{ result: string }> }; error?: { message: string } }
    const outcome = json.data?.results?.[0]?.result ?? json.error?.message ?? `HTTP ${res.status}`
    sim.lastResult = String(outcome)
    if (sim.step % 1 === 0) pushLog(sim, `seq=${sim.seq} → ${outcome}`)
    return { status: res.status, outcome }
  } catch (error) {
    sim.lastResult = error instanceof Error ? error.message : String(error)
    pushLog(sim, `seq=${sim.seq} → ERROR ${sim.lastResult}`)
    return { status: 0, outcome: sim.lastResult }
  }
}

function startSimulation(params: {
  shipmentNumber: string
  origin: { lat: number; lng: number; label: string }
  dest: { lat: number; lng: number; label: string }
  intervalSec?: number
  maxSteps?: number
  deviceId?: string
}): Simulation {
  const existing = sims.get(params.shipmentNumber)
  if (existing?.timer) clearInterval(existing.timer)

  const sim: Simulation = {
    shipmentNumber: params.shipmentNumber,
    deviceId: params.deviceId ?? 'ELD-SIM-9001',
    origin: params.origin,
    dest: params.dest,
    intervalMs: Math.max(3, Math.min(120, params.intervalSec ?? 8)) * 1000,
    seq: 0,
    step: 0,
    maxSteps: params.maxSteps ?? 12,
    timer: null,
    startedAt: new Date().toISOString(),
    log: [],
  }

  sim.timer = setInterval(async () => {
    sim.step++
    if (sim.step > sim.maxSteps) {
      pushLog(sim, 'route complete — simulation finished')
      if (sim.timer) clearInterval(sim.timer)
      sim.timer = null
      return
    }
    await sendPing(sim)
  }, sim.intervalMs)

  sims.set(params.shipmentNumber, sim)
  return sim
}

// ── HTTP surface ─────────────────────────────────────────────────────────────

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

const server = Bun.serve({
  port: PORT,
  idleTimeout: 30,
  async fetch(req) {
    const url = new URL(req.url)

    // 1) Simulated device fleet ─────────────────────────────────────────────
    if (url.pathname === '/simulate' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as {
        shipmentNumber?: string
        originCity?: string
        originState?: string
        destCity?: string
        destState?: string
        intervalSec?: number
        maxSteps?: number
        deviceId?: string
      }
      if (!body.shipmentNumber) return json({ ok: false, error: 'shipmentNumber is required' }, 400)
      const origin = coord(body.originCity, body.originState)
      const dest = coord(body.destCity, body.destState)
      if (!origin || !dest) return json({ ok: false, error: `unknown city — supported: ${Object.keys(CITY).join(', ')}` }, 422)

      const sim = startSimulation({
        shipmentNumber: body.shipmentNumber,
        origin: { ...origin, label: `${body.originCity}, ${body.originState}` },
        dest: { ...dest, label: `${body.destCity}, ${body.destState}` },
        intervalSec: body.intervalSec,
        maxSteps: body.maxSteps,
        deviceId: body.deviceId,
      })
      pushLog(sim, `simulation armed: ${sim.origin.label} → ${sim.dest.label} every ${sim.intervalMs / 1000}s`)
      // fire the first ping immediately so demos are instant
      sim.step = 1
      void sendPing(sim)
      return json({ ok: true, simulation: { ...sim, timer: undefined } })
    }

    if (url.pathname === '/stop' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { shipmentNumber?: string }
      const sim = sims.get(body.shipmentNumber ?? '')
      if (!sim) return json({ ok: false, error: 'no simulation for that shipment' }, 404)
      if (sim.timer) clearInterval(sim.timer)
      sim.timer = null
      pushLog(sim, 'stopped by operator')
      return json({ ok: true, stopped: body.shipmentNumber })
    }

    if (url.pathname === '/status' && req.method === 'GET') {
      return json({
        ok: true,
        service: 'lanebook-gps-simulator',
        activeSimulations: [...sims.values()]
          .filter((s) => s.timer)
          .map((s) => ({ shipmentNumber: s.shipmentNumber, seq: s.seq, step: s.step, maxSteps: s.maxSteps, lastResult: s.lastResult, log: s.log })),
        completed: [...sims.values()].filter((s) => !s.timer).map((s) => s.shipmentNumber),
        receiverCount: received.length,
      })
    }

    // 2) Security self-test against the ingest guards ───────────────────────
    if (url.pathname === '/selftest' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { shipmentNumber?: string; originCity?: string; originState?: string; destCity?: string; destState?: string }
      if (!body.shipmentNumber) return json({ ok: false, error: 'shipmentNumber is required' }, 400)
      const origin = coord(body.originCity, body.originState) ?? CITY['tracy,ca']
      const dest = coord(body.destCity, body.destState) ?? CITY['las vegas,nv']

      const sim: Simulation = {
        shipmentNumber: body.shipmentNumber,
        deviceId: 'ELD-SELFTEST',
        origin: { ...origin, label: 'selftest' },
        dest: { ...dest, label: 'selftest' },
        intervalMs: 1000,
        seq: 0,
        step: 1,
        maxSteps: 12,
        timer: null,
        startedAt: new Date().toISOString(),
        log: [],
      }

      // a) tampered signature
      const a = await sendPing(sim, { tamper: true, eventId: `selftest-tamper-${Date.now()}` })
      // b) stale timestamp (replay window)
      const b = await sendPing(sim, { oldTs: true, eventId: `selftest-replay-${Date.now()}` })
      // c) duplicate eventId (send same twice)
      const dupId = `selftest-dup-${Date.now()}`
      await sendPing(sim, { eventId: dupId })
      const c = await sendPing(sim, { eventId: dupId })
      // d) stale sequence (lower than current)
      const d = await sendPing(sim, { seq: 0, eventId: `selftest-stale-${Date.now()}` })
      // e) unknown shipment
      const e = await sendPing(sim, { eventId: `selftest-unknown-${Date.now()}` })

      return json({
        ok: true,
        checks: {
          tamperedSignature: { expect: '401', got: a.status },
          staleTimestamp: { expect: '401', got: b.status },
          duplicateEventId: { expect: 'duplicate', got: c.outcome },
          staleSequence: { expect: 'stale_seq', got: d.outcome },
          unknownShipment: { expect: 'unknown_shipment', got: e.outcome },
        },
      })
    }

    // 3) Demo customer endpoint — Lanebook's outbound deliveries land here ──
    if (url.pathname === '/webhook-receiver' && req.method === 'POST') {
      const raw = await req.text()
      const sig = req.headers.get('x-lanebook-signature') ?? ''
      const ts = req.headers.get('x-lanebook-timestamp') ?? ''
      const expected = sign(RECEIVER_SECRET, ts, raw)
      const valid = crypto.timingSafeEqual(Buffer.from(sig.replace('sha256=', '')), Buffer.from(expected))
      let payload: Record<string, unknown> = {}
      try {
        payload = JSON.parse(raw) as Record<string, unknown>
      } catch {}
      received.unshift({
        receivedAt: new Date().toISOString(),
        eventType: req.headers.get('x-lanebook-event'),
        deliveryId: req.headers.get('x-lanebook-delivery'),
        signatureValid: valid,
        payload,
      })
      if (received.length > 50) received.pop()
      // Acknowledge non-2xx sometimes to demo retries? Keep deterministic: always 200.
      return json({ received: true, signatureValid: valid })
    }

    if (url.pathname === '/webhook-receiver' && req.method === 'GET') {
      return json({ ok: true, count: received.length, deliveries: received })
    }

    if (url.pathname === '/health') return json({ ok: true, service: 'gps-simulator', ts: new Date().toISOString() })

    return json({ ok: false, error: 'not found', routes: ['/simulate', '/stop', '/status', '/selftest', '/webhook-receiver', '/health'] }, 404)
  },
})

console.log(`[gps-simulator] listening on :${PORT} — tracking secret ${TRACKING_SECRET ? 'loaded' : 'MISSING'}, receiver secret ${RECEIVER_SECRET ? 'loaded' : 'MISSING'}`)
