import { db } from '@/lib/db'
import { registerHandler } from '@/lib/workflow/engine'
import { enqueue, processJobs, processOutbox } from '@/lib/workflow/engine'

/**
 * Workflow engine bootstrap.
 * Registers all job handlers and starts a periodic worker tick so background
 * jobs (notifications, future extraction/webhook/payout pipelines) run without
 * blocking request handling. Single-init guarded for hot reload.
 */

const globalForEngine = globalThis as unknown as { __lanebookEngineStarted?: boolean }

export function startEngine() {
  if (globalForEngine.__lanebookEngineStarted) return
  globalForEngine.__lanebookEngineStarted = true

  registerHandler('notification.send', async (payload) => {
    const title = String(payload.title ?? '')
    const body = String(payload.body ?? '')
    const level = (payload.level as 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR') ?? 'INFO'
    if (!title) throw new Error('notification.send requires a title')

    // Admin broadcast: fan out to every active ops user.
    const targets =
      payload.adminBroadcast
        ? (await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })).map((u) => u.id)
        : [String(payload.userId ?? '')]

    const rows = targets
      .filter((userId) => userId.length > 0)
      .map((userId) => ({ userId, title, body, level, metadata: (payload.metadata as never) ?? undefined }))
    if (rows.length === 0) throw new Error('notification.send resolved to zero recipients')

    await db.notification.createMany({ data: rows })
  })

  const tick = async () => {
    try {
      await processOutbox()
      await processJobs()
    } catch (error) {
      console.error('[lanebook:engine] tick failed', error)
    }
  }

  void tick()
  setInterval(tick, 15_000).unref?.()
}

export { enqueue }
