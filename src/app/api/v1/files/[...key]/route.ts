import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ApiError } from '@/lib/api/response'
import { requireAuth } from '@/lib/auth/session'
import { readUpload, uploadContentType } from '@/lib/storage'

/**
 * GET /api/v1/files/:key... — authenticated document download.
 * Access rules:
 *  - ADMIN  → any stored document
 *  - CARRIER→ only documents belonging to their own carrier
 *  - CUSTOMER → carrier documents are never exposed (customer docs arrive in Slice 4)
 * The catch-all key maps 1:1 to the storage layer's logical fileKey.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  try {
    const user = await requireAuth()
    const { key } = await params
    const fileKey = key.join('/')

    if (fileKey.startsWith('carrier-docs/')) {
      if (user.role === 'CUSTOMER') throw ApiError.forbidden()

      if (user.role === 'CARRIER') {
        const doc = await db.carrierDocument.findFirst({
          where: { fileKey, carrierId: user.carrierId ?? '__none__' },
          select: { id: true },
        })
        if (!doc) throw ApiError.notFound('File not found')
      }
    } else if (fileKey.startsWith('shipment-docs/')) {
      // Shipment documents: ADMIN any; CARRIER/CUSTOMER only if the document
      // belongs to a shipment of their own account.
      if (user.role !== 'ADMIN') {
        const doc = await db.shipmentDocument.findFirst({
          where: {
            fileKey,
            shipment: user.role === 'CARRIER'
              ? { carrierId: user.carrierId ?? '__none__' }
              : { customerId: user.customerId ?? '__none__' },
          },
          select: { id: true },
        })
        if (!doc) throw ApiError.notFound('File not found')
      }
    } else {
      throw ApiError.notFound('Unknown file namespace')
    }

    const bytes = await readUpload(fileKey)
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': uploadContentType(fileKey),
        'Content-Disposition': `inline; filename="${fileKey.split('/').pop() ?? 'document'}"`,
        'Cache-Control': 'private, max-age=60',
      },
    })
  } catch (error) {
    return fail(error)
  }
}
