import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * Local file storage with an object-storage-agnostic API.
 * Files are addressed by a logical `fileKey` (`carrier-docs/<uuid>-<name>.pdf`),
 * so swapping the implementation for S3/GCS later is a drop-in change:
 * every caller only ever touches `saveUpload` / `readUpload` / `resolveUploadPath`.
 *
 * Security invariants:
 *  - Keys are validated against `..`, absolute paths and control characters.
 *  - Only an allow-list of MIME types is accepted (freight documents: PDF/images).
 *  - Hard 10 MB size cap per document.
 */

const UPLOAD_ROOT = path.join(process.cwd(), 'upload')

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
])

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // 10 MB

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

/** Validates and persists an uploaded file; returns the logical reference. */
export async function saveUpload(params: {
  folder: 'carrier-docs' | 'shipment-docs'
  file: File
}): Promise<StoredFile> {
  const { folder, file } = params

  if (!ALLOWED_MIME.has(file.type)) {
    throw new UploadError(`Unsupported file type "${file.type}" — upload a PDF, PNG, JPEG or WEBP document`)
  }
  if (file.size <= 0) throw new UploadError('File is empty')
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError('File exceeds the 10 MB limit')

  const fileName = sanitizeFileName(file.name || 'document')
  const fileKey = `${folder}/${randomUUID()}-${fileName}`
  const target = path.join(UPLOAD_ROOT, fileKey)

  await mkdir(path.dirname(target), { recursive: true })
  const bytes = Buffer.from(await file.arrayBuffer())
  await writeFile(target, bytes)

  return { fileKey, fileName: file.name || fileName, sizeBytes: bytes.byteLength, contentType: file.type }
}

/** Reads a stored file by logical key (validated against traversal). */
export async function readUpload(fileKey: string): Promise<Buffer> {
  assertSafeKey(fileKey)
  const target = path.join(UPLOAD_ROOT, fileKey)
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
