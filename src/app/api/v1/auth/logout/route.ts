import { ok, fail } from '@/lib/api/response'
import { SESSION_COOKIE } from '@/lib/auth/session'

export async function POST() {
  try {
    const res = ok({ loggedOut: true })
    res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, maxAge: 0, path: '/' })
    return res
  } catch (error) {
    return fail(error)
  }
}
