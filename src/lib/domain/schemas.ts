import { z } from 'zod'

export const addressSchema = z.object({
  city: z.string().min(1).max(120),
  state: z.string().min(1).max(60),
  postalCode: z.string().max(20).optional(),
  address: z.string().max(240).optional(),
})

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
})

export const registerSchema = z.object({
  companyName: z.string().min(2).max(160),
  contactName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(6).max(30),
  password: z.string().min(8).max(128),
})

export const quoteSubmitSchema = z.object({
  origin: addressSchema,
  destination: addressSchema,
  equipmentType: z.enum(['DRY_VAN', 'FLATBED', 'REEFER', 'BOX_TRUCK', 'INTERMODAL', 'POWER_ONLY']),
  commodity: z.string().min(2).max(160),
  weightLbs: z.coerce.number().int().positive().max(100000).optional(),
  pickupDate: z.coerce.date().optional(),
  deliveryDate: z.coerce.date().optional(),
  customerNotes: z.string().max(1000).optional(),
})

export const quotePriceSchema = z.object({
  quotedRate: z.coerce.number().positive().max(1_000_000),
  costRate: z.coerce.number().min(0).max(1_000_000).optional(),
  validUntil: z.coerce.date().optional(),
  internalNotes: z.string().max(1000).optional(),
})

export const quoteDeclineSchema = z.object({
  reason: z.string().max(500).optional(),
})

export const shipmentAdvanceSchema = z.object({
  to: z.enum(['BOOKED', 'DISPATCHED', 'PICKED_UP', 'IN_TRANSIT', 'AT_DELIVERY', 'DELIVERED', 'POD_RECEIVED', 'CANCELLED']),
  reason: z.string().max(500).optional(),
})

// ── Carrier onboarding ────────────────────────────────────────

export const carrierApplySchema = z.object({
  legalName: z.string().min(2).max(160),
  dbaName: z.string().max(160).optional(),
  mcNumber: z.string().regex(/^[0-9]{5,8}$/, 'MC number must be 5-8 digits'),
  dotNumber: z.string().regex(/^[0-9]{4,10}$/, 'DOT number must be 4-10 digits').optional(),
  email: z.string().email(),
  phone: z.string().min(6).max(30),
  address: addressSchema,
  notes: z.string().max(1000).optional(),
})

export const carrierApproveSchema = z.object({
  insuranceExpiry: z.coerce.date().refine((d) => d.getTime() > Date.now(), 'Insurance expiry must be in the future'),
  notes: z.string().max(1000).optional(),
})

export const carrierRejectSchema = z.object({
  reason: z.string().min(3).max(1000),
})

export const carrierDocumentReviewSchema = z.object({
  status: z.enum(['PROCESSED', 'NEEDS_REVIEW', 'FAILED']),
  expiryDate: z.coerce.date().optional(),
  notes: z.string().max(1000).optional(),
})

// ── Rate confirmations ────────────────────────────────────────

export const rateConfCreateSchema = z.object({
  carrierId: z.string().min(1),
  rate: z.coerce.number().positive().max(1_000_000),
  send: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
})

export const rateConfDeclineSchema = z.object({
  reason: z.string().min(3).max(500),
})

// ── Settlements (carrier payouts) ───────────────────────────────

export const settlementMarkPaidSchema = z.object({
  method: z.enum(['ACH', 'CHECK', 'WIRE', 'OTHER']).optional(),
  reference: z.string().trim().min(1).max(80).optional(),
  notes: z.string().trim().max(500).optional(),
})

// ── Tracking webhook (inbound GPS ingest) ──────────────────────

const trackingEventSchema = z.object({
  eventId: z.string().min(6).max(120),
  shipmentNumber: z.string().min(3).max(40),
  deviceId: z.string().min(1).max(80),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  speedKph: z.coerce.number().min(0).max(200).optional(),
  headingDeg: z.coerce.number().min(0).max(360).optional(),
  seq: z.coerce.number().int().min(0).optional(),
  recordedAt: z.string().datetime({ offset: true }).or(z.string().datetime()).optional(),
})

export const trackingIngestSchema = z.object({
  events: z.array(trackingEventSchema).min(1).max(100),
})

// ── Outbound webhook endpoints ─────────────────────────────────

export const webhookEndpointCreateSchema = z.object({
  label: z.string().min(2).max(120),
  url: z.string().url().refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'URL must be http(s)'),
  events: z.array(z.enum(['tracking.ping', 'shipment.status.changed', 'shipment.created', 'rate.accepted', '*'])).min(1),
  active: z.boolean().optional(),
})

export const webhookEndpointUpdateSchema = z.object({
  label: z.string().min(2).max(120).optional(),
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'URL must be http(s)')
    .optional(),
  events: z.array(z.enum(['tracking.ping', 'shipment.status.changed', 'shipment.created', 'rate.accepted', '*'])).min(1).optional(),
  active: z.boolean().optional(),
  rotateSecret: z.boolean().optional(),
})

export type CarrierApplyInput = z.infer<typeof carrierApplySchema>
export type AddressInput = z.infer<typeof addressSchema>
export type QuoteSubmitInput = z.infer<typeof quoteSubmitSchema>
