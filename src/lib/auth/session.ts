import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { verifySession, type SessionClaims } from '@/lib/auth/jwt'
import { ApiError } from '@/lib/api/response'

export const SESSION_COOKIE = 'lanebook_session'

export type AuthUser = SessionClaims & {
  customerId: string | null
  carrierId: string | null
}

/**
 * Reads the session cookie, verifies the JWT, and loads the fresh user record
 * (so deactivated users or changed roles are reflected immediately).
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null

  const claims = await verifySession(token)
  if (!claims) return null

  const user = await db.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, email: true, name: true, role: true, isActive: true, customerId: true, carrierId: true },
  })
  if (!user || !user.isActive) return null

  return {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    customerId: user.customerId,
    carrierId: user.carrierId,
  }
}

export async function requireAuth(): Promise<AuthUser> {
  const user = await getAuthUser()
  if (!user) throw ApiError.unauthorized()
  return user
}

export type UserAuthRole = 'ADMIN' | 'CUSTOMER' | 'CARRIER'

export async function requireRole(...roles: UserAuthRole[]): Promise<AuthUser> {
  const user = await requireAuth()
  if (!roles.includes(user.role)) throw ApiError.forbidden()
  return user
}
