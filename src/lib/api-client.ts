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
 *
 * `port` targets a local mini-service through the dev gateway
 * (relative URLs only — the gateway rewrites via ?XTransformPort).
 */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown; port?: number }): Promise<T> {
  const { json, port, ...rest } = init ?? {}

  let url: string
  if (port) {
    const separator = path.includes('?') ? '&' : '?'
    url = `${path}${separator}XTransformPort=${port}`
  } else {
    url = `/api/v1${path}`
  }

  const res = await fetch(url, {
    ...rest,
    // A JSON payload implies a write — default to POST unless told otherwise,
    // otherwise fetch() throws on GET-with-body before a request is even sent.
    method: rest.method ?? (json !== undefined ? 'POST' : 'GET'),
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
