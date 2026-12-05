import { nextNumber } from '@/lib/domain/numbers'
import type { Prisma } from '@prisma/client'

/**
 * Carrier payouts (Slice 4 completion). A settlement is accrued exactly once
 * per shipment — when the freight reaches DELIVERED / POD_RECEIVED — for the
 * assigned carrier at the agreed carrierRate. Ops marks it PAID from the
 * admin settlements view; the carrier sees the whole money trail in the
 * carrier portal.
 */

export const SETTLEMENT_METHODS = ['ACH', 'CHECK', 'WIRE', 'OTHER'] as const

export type SettledShipment = {
  id: string
  number: string
  carrierId: string | null
  carrierRate: Prisma.Decimal | null
}

export interface AccruedSettlement {
  id: string
  number: string
  amount: Prisma.Decimal
}

/**
 * Accrue a PENDING settlement for a delivered shipment — idempotent via the
 * unique shipmentId constraint. Must run inside the caller's transaction.
 * Returns null when there is nothing to settle (no carrier / no carrier rate)
 * or a settlement already exists.
 */
export async function accrueSettlement(
  tx: Prisma.TransactionClient,
  shipment: SettledShipment,
): Promise<AccruedSettlement | null> {
  if (!shipment.carrierId || shipment.carrierRate == null) return null

  const existing = await tx.settlement.findUnique({
    where: { shipmentId: shipment.id },
    select: { id: true },
  })
  if (existing) return null

  const number = await nextNumber('SET', tx)
  const created = await tx.settlement.create({
    data: {
      number,
      shipmentId: shipment.id,
      carrierId: shipment.carrierId,
      amount: shipment.carrierRate,
      status: 'PENDING',
    },
    select: { id: true, number: true, amount: true },
  })
  return created
}
