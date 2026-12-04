import { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { loginSchema } from '@/lib/domain/schemas'
import { signSession } from '@/lib/auth/jwt'
import { SESSION_COOKIE } from '@/lib/auth/session'
import { audit } from '@/lib/audit'

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json())

    const user = await db.user.findUnique({ where: { email: body.email.toLowerCase() } })
    if (!user || !user.isActive) throw ApiError.unauthorized('Invalid email or password')

    const valid = await bcrypt.compare(body.password, user.passwordHash)
    if (!valid) throw ApiError.unauthorized('Invalid email or password')

    const token = await signSession({ sub: user.id, email: user.email, name: user.name, role: user.role })
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    await audit({
      actorId: user.id,
      actorRole: user.role,
      action: 'auth.login',
      entityType: 'User',
      entityId: user.id,
      ip: req.headers.get('x-forwarded-for'),
    })

    const res = ok({
      user: { id: user.id, email: user.email, name: user.name, role: user.role, customerId: user.customerId, carrierId: user.carrierId },
    })
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
      path: '/',
    })
    return res
  } catch (error) {
    return fail(error)
  }
}
