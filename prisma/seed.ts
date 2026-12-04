/**
 * Lanebook demo seed — idempotent (skips if an admin already exists).
 * Creates demo portals: ops admin, customer company, approved carrier,
 * plus a realistic quote pipeline and shipments with tracking history.
 *
 * Run: bun run db:seed
 */
import { ensureDatabaseEnv } from '../src/lib/env'

ensureDatabaseEnv()

import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const db = new PrismaClient()

async function main() {
  const existingAdmin = await db.user.findUnique({ where: { email: 'admin@lanebook.io' } })
  if (existingAdmin) {
    console.log('Seed skipped — demo data already present.')
    return
  }

  const hash = (pw: string) => bcrypt.hashSync(pw, 10)

  // ── Admin ──────────────────────────────────────────────
  const admin = await db.user.create({
    data: {
      email: 'admin@lanebook.io',
      passwordHash: hash('Lanebook!2025'),
      name: 'Ops Control',
      role: 'ADMIN',
    },
  })

  // ── Customer org ───────────────────────────────────────
  const customer = await db.customer.create({
    data: {
      companyName: 'Meridian Foods Inc.',
      contactName: 'Sarah Mitchell',
      email: 'ops@meridianfoods.com',
      phone: '+1 209 555 0142',
      billingAddress: { address: '1200 Industrial Pkwy', city: 'Tracy', state: 'CA', postalCode: '95376' },
    },
  })
  const customerUser = await db.user.create({
    data: {
      email: 'demo@meridianfoods.com',
      passwordHash: hash('Customer!2025'),
      name: 'Sarah Mitchell',
      role: 'CUSTOMER',
      phone: '+1 209 555 0142',
      customerId: customer.id,
    },
  })

  // ── Carrier org ────────────────────────────────────────
  const carrier = await db.carrier.create({
    data: {
      legalName: 'Ridgeline Transport LLC',
      dbaName: 'Ridgeline',
      mcNumber: 'MC-1042857',
      dotNumber: 'DOT-3812094',
      email: 'dispatch@ridgelinetransport.com',
      phone: '+1 925 555 0177',
      status: 'APPROVED',
      reviewedById: admin.id,
      reviewedAt: new Date(),
      insuranceExpiry: new Date(Date.now() + 1000 * 60 * 60 * 24 * 180),
    },
  })
  await db.user.create({
    data: {
      email: 'dispatch@ridgelinetransport.com',
      passwordHash: hash('Carrier!2025'),
      name: 'Mike Torres',
      role: 'CARRIER',
      phone: '+1 925 555 0177',
      carrierId: carrier.id,
    },
  })
  await db.carrierDocument.create({
    data: { carrierId: carrier.id, type: 'INSURANCE_CERT', fileName: 'ridgeline-coi-2025.pdf', fileKey: 'seed/coi.pdf', status: 'PROCESSED', expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 180), reviewedById: admin.id, reviewedAt: new Date() },
  })

  // ── Quote pipeline ─────────────────────────────────────
  const q1 = await db.quote.create({
    data: {
      number: 'Q-2025-00001',
      customerId: customer.id,
      status: 'SUBMITTED',
      origin: { city: 'Fresno', state: 'CA', postalCode: '93706' },
      destination: { city: 'Reno', state: 'NV', postalCode: '89502' },
      equipmentType: 'REEFER',
      commodity: 'Frozen produce — palletized',
      weightLbs: 38400,
      pickupDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 4),
      customerNotes: 'Temp controlled at 34°F, two driver team preferred.',
      validUntil: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
    },
  })
  const q2 = await db.quote.create({
    data: {
      number: 'Q-2025-00002',
      customerId: customer.id,
      status: 'QUOTED',
      origin: { city: 'Tracy', state: 'CA', postalCode: '95376' },
      destination: { city: 'Las Vegas', state: 'NV', postalCode: '89118' },
      equipmentType: 'DRY_VAN',
      commodity: 'Packaged dry goods',
      weightLbs: 42100,
      pickupDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      quotedRate: 2650,
      costRate: 1850,
      marginPct: 30.19,
      quotedById: admin.id,
      quotedAt: new Date(),
      validUntil: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    },
  })
  await db.quote.create({
    data: {
      number: 'Q-2025-00003',
      customerId: customer.id,
      status: 'DECLINED',
      origin: { city: 'Oakland', state: 'CA', postalCode: '94601' },
      destination: { city: 'Phoenix', state: 'AZ', postalCode: '85043' },
      equipmentType: 'FLATBED',
      commodity: 'Steel coils — tarped',
      weightLbs: 46000,
      quotedRate: 3100,
      declinedAt: new Date(),
      declinedReason: 'Rate above budget — will re-tender next month.',
      validUntil: new Date(),
    },
  })

  // ── Shipments with lifecycle history ────────────────────
  const s1 = await db.shipment.create({
    data: {
      number: 'LB-2025-00001',
      customerId: customer.id,
      carrierId: carrier.id,
      status: 'IN_TRANSIT',
      origin: { city: 'Tracy', state: 'CA', postalCode: '95376' },
      destination: { city: 'Las Vegas', state: 'NV', postalCode: '89118' },
      equipmentType: 'DRY_VAN',
      commodity: 'Packaged dry goods',
      weightLbs: 42100,
      pickupDate: new Date(Date.now() - 1000 * 60 * 60 * 26),
      deliveryDate: new Date(Date.now() + 1000 * 60 * 60 * 10),
      customerRate: 2650,
      carrierRate: 1850,
      currentLat: 35.02,
      currentLng: -117.55,
      lastPingAt: new Date(Date.now() - 1000 * 60 * 9),
    },
  })
  const s2 = await db.shipment.create({
    data: {
      number: 'LB-2025-00002',
      customerId: customer.id,
      carrierId: carrier.id,
      status: 'BOOKED',
      origin: { city: 'Stockton', state: 'CA', postalCode: '95206' },
      destination: { city: 'Salt Lake City', state: 'UT', postalCode: '84104' },
      equipmentType: 'REEFER',
      commodity: 'Dairy — chilled',
      weightLbs: 39800,
      pickupDate: new Date(Date.now() + 1000 * 60 * 60 * 30),
      deliveryDate: new Date(Date.now() + 1000 * 60 * 60 * 54),
      customerRate: 3400,
      carrierRate: 2450,
    },
  })
  const s3 = await db.shipment.create({
    data: {
      number: 'LB-2025-00003',
      quoteId: null,
      customerId: customer.id,
      carrierId: carrier.id,
      status: 'POD_RECEIVED',
      origin: { city: 'Modesto', state: 'CA', postalCode: '95354' },
      destination: { city: 'Los Angeles', state: 'CA', postalCode: '90058' },
      equipmentType: 'DRY_VAN',
      commodity: 'Canned goods',
      weightLbs: 43500,
      pickupDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 9),
      deliveryDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 8),
      deliveredAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 8),
      podReceivedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7),
      customerRate: 1750,
      carrierRate: 1250,
    },
  })

  const ev = async (shipmentId: string, type: never, description: string, agoHours: number, metadata?: Record<string, unknown>) => {
    await db.shipmentEvent.create({
      data: {
        shipmentId,
        type,
        description,
        actorId: admin.id,
        actorRole: 'ADMIN',
        metadata: (metadata as never) ?? undefined,
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * agoHours),
      },
    })
  }

  await ev(s1.id, 'CREATED', 'Booking confirmed from quote Q-2025-00002', 30)
  await ev(s1.id, 'STATUS_CHANGED', 'Shipment dispatched — carrier assigned and en route to pickup', 27, { from: 'BOOKED', to: 'DISPATCHED' })
  await ev(s1.id, 'CARRIER_ASSIGNED', 'Carrier Ridgeline Transport LLC (MC-1042857) assigned', 27)
  await ev(s1.id, 'STATUS_CHANGED', 'Freight picked up at origin', 25, { from: 'DISPATCHED', to: 'PICKED_UP' })
  await ev(s1.id, 'STATUS_CHANGED', 'Shipment in transit to destination', 24, { from: 'PICKED_UP', to: 'IN_TRANSIT' })
  await ev(s1.id, 'STATUS_CHANGED', 'Delivery appointment confirmed for tomorrow 10:00', 6)
  await ev(s2.id, 'CREATED', 'Booking confirmed — tender pending carrier confirmation', 12)
  await ev(s3.id, 'CREATED', 'Booking confirmed', 24 * 10)
  await ev(s3.id, 'STATUS_CHANGED', 'Freight picked up at origin', 24 * 9)
  await ev(s3.id, 'STATUS_CHANGED', 'Shipment delivered', 24 * 8, { from: 'AT_DELIVERY', to: 'DELIVERED' })
  await ev(s3.id, 'POD_RECEIVED', 'Proof of delivery received and filed', 24 * 7)

  // Tracking pings along Tracy → Las Vegas corridor (I-15 via Barstow)
  const pingRoute: Array<[number, number, number]> = [
    [37.74, -121.43, 27.5],
    [36.92, -120.02, 26.0],
    [35.32, -118.57, 22.0],
    [35.02, -117.55, 18.5],
    [34.85, -116.95, 21.0],
  ]
  for (const [i, [lat, lng, hoursAgo]] of pingRoute.entries()) {
    await db.trackingPing.create({
      data: {
        shipmentId: s1.id,
        eventId: `seed-ping-${s1.id}-${i}`,
        deviceId: 'RIDGELINE-ELD-042',
        lat,
        lng,
        speedKph: 88 + i * 3,
        headingDeg: 120,
        recordedAt: new Date(Date.now() - 1000 * 60 * 60 * hoursAgo),
      },
    })
  }

  await db.notification.create({
    data: {
      userId: customerUser.id,
      title: 'Welcome to Lanebook',
      body: 'Your customer portal is ready — request quotes and track shipments in real time.',
      level: 'INFO',
    },
  })

  console.log('Seed complete: 3 demo accounts, 3 quotes, 3 shipments, tracking history.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
