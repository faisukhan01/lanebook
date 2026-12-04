import { db } from '@/lib/db'
import type { Job } from '@prisma/client'

/**
 * Lanebook In-House Workflow Engine
 * ─────────────────────────────────
 * A durable, transactional job queue built directly on PostgreSQL.
 *
 * Design decisions (see docs/adr/0001-in-house-workflow-engine.md):
 *  - Transactional outbox: business writes and their jobs commit atomically.
 *  - `FOR UPDATE SKIP LOCKED` claiming: safe concurrent workers, no external queue.
 *  - Exponential backoff with jitter on retryable failures.
 *  - Dead-letter after maxAttempts: poison jobs are quarantined, never lost.
 */

const BASE_DELAY_MS = 1_000
const MAX_DELAY_MS = 60_000

export type JobHandler = (payload: Record<string, unknown>, job: Job) => Promise<void>

const handlers = new Map<string, JobHandler>()

export function registerHandler(type: string, handler: JobHandler) {
  handlers.set(type, handler)
}

/** Enqueue a durable job. Pass idempotencyKey to guarantee at-most-once enqueue. */
export async function enqueue(params: {
  type: string
  payload: Record<string, unknown>
  priority?: number
  runAt?: Date
  maxAttempts?: number
  idempotencyKey?: string
}) {
  try {
    return await db.job.create({
      data: {
        type: params.type,
        payload: params.payload as never,
        priority: params.priority ?? 5,
        runAt: params.runAt ?? new Date(),
        maxAttempts: params.maxAttempts ?? 5,
        idempotencyKey: params.idempotencyKey,
      },
    })
  } catch (error) {
    // Idempotent enqueue: a duplicate key means the job already exists
    // (e.g. daily scan re-scheduled by a previous boot) — return the winner.
    const code = (error as { code?: string })?.code
    if (code === 'P2002' && params.idempotencyKey) {
      return db.job.findUniqueOrThrow({ where: { idempotencyKey: params.idempotencyKey } })
    }
    throw error
  }
}

function backoffMs(attempt: number) {
  const delay = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS)
  return Math.round(delay * (0.5 + Math.random())) // full jitter
}

/**
 * Claim up to `limit` runnable jobs atomically and process them.
 * Safe to call from multiple workers concurrently.
 */
export async function processJobs(limit = 10): Promise<{ processed: number; failed: number }> {
  const now = new Date()
  const jobIds = await db.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Job"
    WHERE "status" = 'PENDING' AND "runAt" <= ${now}
    ORDER BY "priority" ASC, "runAt" ASC
    LIMIT ${limit}
    FOR UPDATE SKIP LOCKED
  `

  let processed = 0
  let failed = 0

  for (const { id } of jobIds) {
    const job = await db.$transaction(async (tx) => {
      const [claimed] = await tx.$queryRaw<Array<Job>>`
        SELECT * FROM "Job" WHERE id = ${id} AND "status" = 'PENDING'
        FOR UPDATE SKIP LOCKED
      `
      if (!claimed) return null
      return tx.job.update({
        where: { id: claimed.id },
        data: { status: 'PROCESSING', attempts: { increment: 1 } },
      })
    })
    if (!job) continue

    const handler = handlers.get(job.type)
    try {
      if (!handler) throw new Error(`No handler registered for job type "${job.type}"`)
      await handler(job.payload as Record<string, unknown>, job)
      await db.job.update({
        where: { id: job.id },
        data: { status: 'COMPLETED', completedAt: new Date(), lastError: null },
      })
      processed++
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const exhausted = job.attempts >= job.maxAttempts
      await db.job.update({
        where: { id: job.id },
        data: {
          status: exhausted ? 'DEAD' : 'PENDING',
          runAt: exhausted ? undefined : new Date(Date.now() + backoffMs(job.attempts)),
          lastError: message.slice(0, 500),
        },
      })
      if (exhausted) {
        console.error(`[lanebook:engine] job ${job.id} (${job.type}) dead-lettered after ${job.attempts} attempts: ${message}`)
      }
      failed++
    }
  }

  return { processed, failed }
}

/**
 * Outbox pump: converts committed domain events into actionable jobs.
 * Called alongside processJobs; guarantees every business event is eventually handled.
 */
export async function processOutbox(limit = 50) {
  const events = await db.$queryRaw<Array<{ id: string; type: string; aggregateType: string; aggregateId: string; payload: unknown }>>`
    SELECT id, type, "aggregateType" AS "aggregateType", "aggregateId" AS "aggregateId", payload
    FROM "OutboxEvent"
    WHERE "processedAt" IS NULL
    ORDER BY "createdAt" ASC
    LIMIT ${limit}
    FOR UPDATE SKIP LOCKED
  `

  for (const event of events) {
    await db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<Array<{ id: string; processedAt: Date | null }>>`
        SELECT id, "processedAt" FROM "OutboxEvent" WHERE id = ${event.id} FOR UPDATE SKIP LOCKED
      `
      if (!locked || locked.processedAt) return

      await enqueue({ type: event.type, payload: event.payload as Record<string, unknown> })
      await tx.outboxEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } })
    })
  }
}

/** Kick the engine without blocking the HTTP response. */
export function kickEngine() {
  void (async () => {
    try {
      await processOutbox()
      await processJobs()
    } catch (error) {
      console.error('[lanebook:engine] tick failed', error)
    }
  })()
}
