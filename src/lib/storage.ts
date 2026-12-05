import { db } from '@/lib/db'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * Durable file storage with an object-storage-agnostic API.
 *
 * Uploaded documents are persisted as `FileBlob` rows in Postgres — Vercel's
 * filesystem is read-only/ephemeral, so disk writes cannot be the source of
 * truth on serverless hosts. DB-backed blobs work identically on Vercel,
 * Docker and local dev. Files are addressed by a logical `fileKey`
 * (`shipment-docs/<uuid>-<name>.pdf`), so swapping in S3/GCS later is a
 * drop-in change: every caller only ever touches `saveUpload` / `readUpload` /
 * `uploadContentType`.
 *
 * Security invariants:
 *  - Keys are validated against `..`, absolute paths and control characters.
 *  - Only an allow-list of MIME types is accepted (freight documents: PDF/images).
 *  - Hard 4 MB size cap per document (Vercel's edge body limit is 4.5 MB).
 *  - `readUpload` falls back to the legacy on-disk `upload/` folder so
 *    documents stored before the DB migration keep working in local/sandbox
 *    environments.
 */

const UPLOAD_ROOT = path.join(process.cwd(), 'upload')

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
])

/** Vercel's serverless body limit is 4.5 MB — keep the app cap safely below it. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // 4 MB

export class UploadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadError'
  }
}

export interface StoredFile {
  fileKey: string
  fileName: string
  sizeBytes: number
  contentType: string
}

function sanitizeFileName(raw: string): string {
  const base = raw.normalize('NFKD').replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return (base || 'document').slice(0, 120)
}

/** Reject path traversal, absolute paths and control characters. */
function assertSafeKey(fileKey: string): void {
  if (!/^[a-z0-9][a-z0-9\-._/]*$/i.test(fileKey) || fileKey.includes('..') || path.isAbsolute(fileKey)) {
    throw new UploadError('Invalid file key')
  }
}

/** Validates and persists an uploaded file to Postgres; returns the logical reference. */
export async function saveUpload(params: {
  folder: 'carrier-docs' | 'shipment-docs'
  file: File
}): Promise<StoredFile> {
  const { folder, file } = params

  if (!ALLOWED_MIME.has(file.type)) {
    throw new UploadError(`Unsupported file type "${file.type}" — upload a PDF, PNG, JPEG or WEBP document`)
  }
  if (file.size <= 0) throw new UploadError('File is empty')
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError('File exceeds the 4 MB limit')

  const fileName = sanitizeFileName(file.name || 'document')
  const fileKey = `${folder}/${randomUUID()}-${fileName}`
  const bytes = Buffer.from(await file.arrayBuffer())

  await db.fileBlob.create({
    data: {
      fileKey,
      bytes,
      contentType: file.type,
      sizeBytes: bytes.byteLength,
    },
  })

  return { fileKey, fileName: file.name || fileName, sizeBytes: bytes.byteLength, contentType: file.type }
}

/** Reads a stored file by logical key (validated against traversal). */
export async function readUpload(fileKey: string): Promise<Buffer> {
  assertSafeKey(fileKey)

  const blob = await db.fileBlob.findUnique({ where: { fileKey }, select: { bytes: true } })
  if (blob) return Buffer.from(blob.bytes)

  // Legacy fallback: documents stored on local disk before the DB-backed
  // storage migration (sandbox/seeded files). Throws ENOENT if absent.
  const target = path.join(UPLOAD_ROOT, fileKey)
  await mkdir(path.dirname(target), { recursive: true }).catch(() => {})
  return readFile(target)
}

export function uploadContentType(fileKey: string): string {
  const ext = path.extname(fileKey).toLowerCase()
  if (ext === '.pdf') return 'application/pdf'
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  return 'application/octet-stream'
}
