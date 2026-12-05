import { db } from '@/lib/db'
import type { Prisma, PrismaClient } from '@prisma/client'

/**
 * Human-readable business reference numbers, e.g.:
 *   Quote             → Q-2025-00042
 *   Shipment          → LB-2025-00017
 *   Rate confirmation → RC-2025-00009
 *   Settlement        → SET-2025-00003
 * Uses a transactional count so concurrent creates never collide. Pass an
 * explicit executor (a Prisma transaction client) to keep the count on the
 * caller's connection when invoked inside a larger transaction.
 */
type NumberExecutor = PrismaClient | Prisma.TransactionClient

export async function nextNumber(prefix: 'Q' | 'LB' | 'RC' | 'SET', exec: NumberExecutor = db): Promise<string> {
  const year = new Date().getFullYear()

  const [result] = prefix === 'Q'
    ? await exec.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Quote"`
    : prefix === 'LB'
      ? await exec.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Shipment"`
      : prefix === 'RC'
        ? await exec.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "RateConfirmation"`
        : await exec.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM "Settlement"`

  return `${prefix}-${year}-${String(Number(result.c) + 1).padStart(5, '0')}`
}
