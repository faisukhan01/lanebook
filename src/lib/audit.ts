import { db } from '@/lib/db'
import type { UserRole } from '@prisma/client'

/**
 * Writes an immutable audit record for security-relevant and state-changing actions.
 * Audit failures never break the business flow — they are logged for observability.
 */
export async function audit(params: {
  actorId?: string | null
  actorRole?: UserRole | null
  action: string
  entityType: string
  entityId: string
  metadata?: Record<string, unknown>
  ip?: string | null
}) {
  try {
    await db.auditLog.create({
      data: {
        actorId: params.actorId ?? undefined,
        actorRole: params.actorRole ?? undefined,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata ?? undefined,
        ip: params.ip ?? undefined,
      },
    })
  } catch (error) {
    console.error('[lanebook:audit] failed to persist audit entry', error)
  }
}
