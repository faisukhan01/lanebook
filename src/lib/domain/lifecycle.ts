import type { ShipmentStatus } from '@prisma/client'

/**
 * Shipment lifecycle state machine.
 * Every transition is validated server-side; illegal jumps are rejected
 * and every accepted transition is written to the audit stream.
 */

export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  BOOKED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'CANCELLED'],
  IN_TRANSIT: ['AT_DELIVERY', 'CANCELLED'],
  AT_DELIVERY: ['DELIVERED'],
  DELIVERED: ['POD_RECEIVED'],
  POD_RECEIVED: [],
  CANCELLED: [],
}

export const TERMINAL_STATUSES: ShipmentStatus[] = ['POD_RECEIVED', 'CANCELLED']

export function canTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
  return SHIPMENT_TRANSITIONS[from]?.includes(to) ?? false
}

export const STATUS_LABELS: Record<ShipmentStatus, string> = {
  BOOKED: 'Booked',
  DISPATCHED: 'Dispatched',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  AT_DELIVERY: 'At Delivery',
  DELIVERED: 'Delivered',
  POD_RECEIVED: 'POD Received',
  CANCELLED: 'Cancelled',
}

export const EVENT_DESCRIPTIONS: Partial<Record<ShipmentStatus, string>> = {
  DISPATCHED: 'Shipment dispatched — carrier assigned and en route to pickup',
  PICKED_UP: 'Freight picked up at origin',
  IN_TRANSIT: 'Shipment in transit to destination',
  AT_DELIVERY: 'Shipment arrived at delivery location',
  DELIVERED: 'Shipment delivered',
  POD_RECEIVED: 'Proof of delivery received and filed',
  CANCELLED: 'Shipment cancelled',
}
