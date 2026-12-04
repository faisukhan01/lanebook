import { SignJWT, jwtVerify } from 'jose'
import type { UserRole } from '@prisma/client'

const ISSUER = 'lanebook'
const AUDIENCE = 'lanebook-api'

function secretKey() {
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('JWT_SECRET is not configured')
  return new TextEncoder().encode(secret)
}

export interface SessionClaims {
  sub: string
  email: string
  name: string
  role: UserRole
}

export async function signSession(claims: SessionClaims, maxAgeSeconds = 60 * 60 * 24 * 7) {
  return new SignJWT({ email: claims.email, name: claims.name, role: claims.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(secretKey())
}

export async function verifySession(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: ISSUER, audience: AUDIENCE })
    if (!payload.sub) return null
    return {
      sub: payload.sub,
      email: String(payload.email ?? ''),
      name: String(payload.name ?? ''),
      role: payload.role as UserRole,
    }
  } catch {
    return null
  }
}
