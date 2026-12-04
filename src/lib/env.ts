import fs from 'node:fs'
import path from 'node:path'

/**
 * Environment bootstrap for the Prisma runtime.
 *
 * In some hosting sandboxes a global DATABASE_URL (e.g. a local SQLite file)
 * is injected into every process and shadows the project's own `.env`.
 * Prisma's CLI (db push / migrate) resolves `.env` itself, but runtime clients
 * inherit the shadowed value. This bootstrap makes the runtime deterministic:
 * the project `.env` wins for the keys it defines, unless the process was
 * started with an explicit non-default DATABASE_URL.
 */

function parseEnvFile(filePath: string): Record<string, string> {
  const content = fs.readFileSync(filePath, 'utf8')
  const vars: Record<string, string> = {}
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    vars[key] = value
  }
  return vars
}

const globalForEnv = globalThis as unknown as { __lanebookEnvReady?: boolean }

export function ensureDatabaseEnv() {
  if (globalForEnv.__lanebookEnvReady) return
  globalForEnv.__lanebookEnvReady = true

  const current = process.env.DATABASE_URL ?? ''
  const looksLikeForeignDefault = current.startsWith('file:') || current.length === 0

  if (looksLikeForeignDefault) {
    try {
      const fileVars = parseEnvFile(path.join(process.cwd(), '.env'))
      for (const key of ['DATABASE_URL', 'DIRECT_URL', 'JWT_SECRET', 'LLM_PROVIDER']) {
        if (fileVars[key]) process.env[key] = fileVars[key]
      }
    } catch {
      console.warn('[lanebook:env] could not read .env for runtime bootstrap; relying on process env')
    }
  }
}

ensureDatabaseEnv()
