import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'

/** GET /api/v1/notifications — latest notifications for the signed-in user. */
export async function GET() {
  try {
    const user = await requireAuth()
    const notifications = await db.notification.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
      take: 30,
    })
    return ok(
      notifications.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        level: n.level,
        readAt: n.readAt,
        createdAt: n.createdAt,
      })),
      { unread: notifications.filter((n) => !n.readAt).length },
    )
  } catch (error) {
    return fail(error)
  }
}

/** PATCH /api/v1/notifications — mark all notifications as read. */
export async function PATCH() {
  try {
    const user = await requireAuth()
    await db.notification.updateMany({ where: { userId: user.sub, readAt: null }, data: { readAt: new Date() } })
    return ok({ markedAll: true })
  } catch (error) {
    return fail(error)
  }
}
