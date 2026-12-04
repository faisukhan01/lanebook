export class ApiClientError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: Array<{ path: string; message: string }>,
  ) {
    super(message)
  }
}

/**
 * Typed fetch wrapper for the Lanebook REST API.
 * Unwraps the { data, meta } envelope and normalizes errors.
 */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(`/api/v1${path}`, {
    ...rest,
    credentials: 'same-origin',
    headers: {
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(rest.headers ?? {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })

  let payload: { data?: T; meta?: Record<string, unknown>; error?: { code: string; message: string; details?: Array<{ path: string; message: string }> } } | null = null
  try {
    payload = await res.json()
  } catch {
    // non-JSON response — fall through to status handling
  }

  if (!res.ok) {
    const err = payload?.error
    throw new ApiClientError(err?.message ?? `Request failed (${res.status})`, err?.code ?? 'UNKNOWN', res.status, err?.details)
  }
  return payload?.data as T
}

export interface SessionUser {
  id: string
  email: string
  name: string
  role: 'ADMIN' | 'CUSTOMER' | 'CARRIER'
  customerId?: string | null
  carrierId?: string | null
}
