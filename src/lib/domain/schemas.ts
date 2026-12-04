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

export type AddressInput = z.infer<typeof addressSchema>
export type QuoteSubmitInput = z.infer<typeof quoteSubmitSchema>
