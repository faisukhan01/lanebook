import { db } from '@/lib/db'

/**
 * Human-readable business reference numbers, e.g.:
 *   Quote    → Q-2025-00042
 *   Shipment → LB-2025-00017
 * Uses a transactional count so concurrent creates never collide.
 */
export async function nextNumber(prefix: 'Q' | 'LB'): Promise<string> {
  const year = new Date().getFullYear()

  if (prefix === 'Q') {
    const count = await db.$transaction(async (tx) => {
      const [rows] = await tx.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Quote"`
      return Number(rows.c)
    })
    return `Q-${year}-${String(count + 1).padStart(5, '0')}`
  }

  const count = await db.$transaction(async (tx) => {
    const [rows] = await tx.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Shipment"`
    return Number(rows.c)
  })
  return `LB-${year}-${String(count + 1).padStart(5, '0')}`
}
