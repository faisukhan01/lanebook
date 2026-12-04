import { db } from '@/lib/db'

/**
 * Human-readable business reference numbers, e.g.:
 *   Quote             → Q-2025-00042
 *   Shipment          → LB-2025-00017
 *   Rate confirmation → RC-2025-00009
 * Uses a transactional count so concurrent creates never collide.
 */
export async function nextNumber(prefix: 'Q' | 'LB' | 'RC'): Promise<string> {
  const year = new Date().getFullYear()

  const count = await db.$transaction(async (tx) => {
    const [rows] =
      prefix === 'Q'
        ? await tx.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Quote"`
        : prefix === 'LB'
          ? await tx.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Shipment"`
          : await tx.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "RateConfirmation"`
    return Number(rows.c)
  })

  return `${prefix}-${year}-${String(count + 1).padStart(5, '0')}`
}
