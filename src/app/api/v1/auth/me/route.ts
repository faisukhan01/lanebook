import { ok, fail } from '@/lib/api/response'
import { getAuthUser } from '@/lib/auth/session'

export async function GET() {
  try {
    const user = await getAuthUser()
    return ok({ user })
  } catch (error) {
    return fail(error)
  }
}
