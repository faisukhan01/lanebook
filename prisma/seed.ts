/**
 * Lanebook demo seed — idempotent.
 * Core seed (accounts, quotes, shipments) runs once; a second "ensure" pass
 * upgrades existing installs with Slice 2 demo data (carrier application with
 * real documents, accepted rate confirmation) without duplicating anything.
 *
 * Run: bun run db:seed
 */
import { ensureDatabaseEnv } from '../src/lib/env'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

ensureDatabaseEnv()

import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const db = new PrismaClient()

async function main() {
  const existingAdmin = await db.user.findUnique({ where: { email: 'admin@lanebook.io' } })
  if (!existingAdmin) {
    await seedCore()
  } else {
    console.log('Core seed skipped — demo data already present.')
  }
  await ensureSlice2()
  await ensureSlice3()
  await ensureSettlements()
}

async function seedCore() {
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
  await db.quote.create({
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
  await db.quote.create({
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
      status: 'BOOKED',
      origin: { city: 'Stockton', state: 'CA', postalCode: '95206' },
      destination: { city: 'Salt Lake City', state: 'UT', postalCode: '84104' },
      equipmentType: 'REEFER',
      commodity: 'Dairy — chilled',
      weightLbs: 39800,
      pickupDate: new Date(Date.now() + 1000 * 60 * 60 * 30),
      deliveryDate: new Date(Date.now() + 1000 * 60 * 60 * 54),
      customerRate: 3400,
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

  // Settlement for the delivered shipment (paid demo payout for the carrier).
  // Lives in the ensure pass below — the core seed only runs on fresh installs.

  console.log('Seed complete: 3 demo accounts, 3 quotes, 3 shipments, tracking history.')
}

/** Slice 4 settlements demo data (upsert-safe on every run). */
async function ensureSettlements() {
  const s3 = await db.shipment.findUnique({
    where: { number: 'LB-2025-00003' },
    select: { id: true, carrierId: true },
  })
  const admin = await db.user.findUnique({ where: { email: 'admin@lanebook.io' }, select: { id: true } })
  if (!s3 || !s3.carrierId || !admin) {
    console.log('Settlements ensure skipped — demo shipment or admin not found.')
    return
  }

  const paidAt = new Date(Date.now() - 1000 * 60 * 60 * 24 * 6)
  const existing = await db.settlement.findUnique({ where: { shipmentId: s3.id } })
  if (existing) {
    await db.settlement.update({
      where: { id: existing.id },
      data: {
        amount: 1250,
        status: 'PAID',
        method: 'WIRE',
        reference: 'WIR-88214',
        notes: 'Weekly batch payout — freight week 45',
        paidAt,
        paidByAdminId: admin.id,
      },
    })
  } else {
    const count = await db.settlement.count()
    await db.settlement.create({
      data: {
        number: `SET-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
        shipmentId: s3.id,
        carrierId: s3.carrierId,
        amount: 1250,
        status: 'PAID',
        method: 'WIRE',
        reference: 'WIR-88214',
        notes: 'Weekly batch payout — freight week 45',
        paidAt,
        paidByAdminId: admin.id,
      },
    })
  }
  console.log('Settlements: demo payout record ensured (LB-2025-00003, paid).')
}

// ── Slice 2 demo data (upsert-safe on every run) ─────────────

/** Minimal but valid single-page PDF for document-demo downloads. */
function tinyPdf(text: string): Buffer {
  const stream = `BT /F1 14 Tf 72 720 Td (${text.replace(/[^\x20-\x7E]/g, '')}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((obj, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
  })
  const xrefStart = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

async function writeDocFile(fileKey: string, text: string) {
  const target = path.join(process.cwd(), 'upload', fileKey)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, tinyPdf(text))
}

async function ensureSlice2() {
  // 1) A live PENDING application for the admin review flow (real files on disk).
  const sunrise = await db.carrier.upsert({
    where: { mcNumber: '1098233' },
    create: {
      legalName: 'Sunrise Logistics Inc.',
      mcNumber: '1098233',
      dotNumber: '3729110',
      email: 'dispatch@sunriselogistics.com',
      phone: '+1 213 555 0186',
      address: { city: 'Long Beach', state: 'CA', postalCode: '90802' } as never,
      status: 'PENDING',
      notes: 'Applied via the public onboarding form — 12 trucks, reefer focus.',
    },
    update: {},
  })

  const sunriseDocs: Array<{ type: 'MC_AUTHORITY' | 'INSURANCE_CERT'; fileKey: string; label: string }> = [
    { type: 'MC_AUTHORITY', fileKey: 'carrier-docs/seed-sunrise-mc-authority.pdf', label: 'Sunrise Logistics - MC Authority' },
    { type: 'INSURANCE_CERT', fileKey: 'carrier-docs/seed-sunrise-insurance-cert.pdf', label: 'Sunrise Logistics - Certificate of Insurance' },
  ]
  for (const d of sunriseDocs) {
    await writeDocFile(d.fileKey, d.label)
    await db.carrierDocument.upsert({
      where: { carrierId_type: { carrierId: sunrise.id, type: d.type } },
      create: { carrierId: sunrise.id, type: d.type, fileName: d.fileKey.split('/').pop()!, fileKey: d.fileKey, status: 'UPLOADED' },
      update: { fileName: d.fileKey.split('/').pop()!, fileKey: d.fileKey, status: 'UPLOADED' },
    })
  }

  // 2) Ridgeline keeps a real (downloadable) insurance certificate and insurance
  //    that expires soon so the daily engine scan has something to flag.
  const ridgeline = await db.carrier.findUnique({ where: { mcNumber: 'MC-1042857' } })
  if (ridgeline) {
    const ridgelineKey = 'carrier-docs/seed-ridgeline-insurance-cert.pdf'
    await writeDocFile(ridgelineKey, 'Ridgeline Transport - Certificate of Insurance')
    const soon = new Date(Date.now() + 1000 * 60 * 60 * 24 * 10)
    await db.carrier.update({ where: { id: ridgeline.id }, data: { insuranceExpiry: soon } })
    await db.carrierDocument.updateMany({
      where: { carrierId: ridgeline.id, type: 'INSURANCE_CERT' },
      data: { fileName: 'seed-ridgeline-insurance-cert.pdf', fileKey: ridgelineKey, expiryDate: soon },
    })
  }

  // 3) Accepted rate confirmation history for the in-transit load.
  const s1 = await db.shipment.findUnique({ where: { number: 'LB-2025-00001' }, select: { id: true, carrierId: true } })
  if (s1?.carrierId) {
    await db.rateConfirmation.upsert({
      where: { number: 'RC-2025-00001' },
      create: {
        number: 'RC-2025-00001',
        shipmentId: s1.id,
        carrierId: s1.carrierId,
        rate: 1850,
        status: 'ACCEPTED',
        sentAt: new Date(Date.now() - 1000 * 60 * 60 * 28),
        acceptedAt: new Date(Date.now() - 1000 * 60 * 60 * 27),
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 28),
      },
      update: {},
    })
  }

  // 4) LB-2025-00002 is the live tender demo: BOOKED with no carrier yet.
  await db.shipment.updateMany({
    where: { number: 'LB-2025-00002', status: 'BOOKED' },
    data: { carrierId: null, carrierRate: null },
  })

  console.log('Slice 2 seed ensured: pending carrier application with documents, rate con history, tender demo load.')
}

/**
 * Slice 3: outbound webhook demo — a customer subscription pointing at the
 * local receiver (mini-services/gps-simulator :3031). The secret matches the
 * receiver's DEMO_RECEIVER_SECRET so deliveries verify end-to-end in demos.
 */
async function ensureSlice3() {
  await db.webhookEndpoint.upsert({
    where: { id: 'seed-endpoint-meridian' },
    create: {
      id: 'seed-endpoint-meridian',
      label: 'Meridian Foods — live tracking feed',
      url: 'http://localhost:3031/webhook-receiver',
      secret: 'whsec_demo_receiver_9f3ac2b1',
      events: ['tracking.ping', 'shipment.status.changed'],
      active: true,
    },
    update: {
      url: 'http://localhost:3031/webhook-receiver',
      active: true,
    },
  })
  console.log('Slice 3 seed ensured: demo webhook endpoint for the tracking feed.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
