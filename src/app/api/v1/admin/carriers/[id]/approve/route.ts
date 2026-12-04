import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { carrierApproveSchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'

/** Human-readable temporary password, e.g. "Lb7-Kq2m-Xf9n". */
function generateTempPassword(): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const pick = (n: number) => Array.from(randomBytes(n)).map((b) => alphabet[b % alphabet.length]).join('')
  return `${pick(3)}-${pick(4)}-${pick(4)}`
}

/**
 * POST /api/v1/admin/carriers/:id/approve — compliance sign-off.
 * Requires MC authority + insurance certificate on file and a future insurance
 * expiry. Atomically approves the carrier and provisions its portal login;
 * the temporary password is returned exactly once for secure out-of-band handoff.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params
    const body = carrierApproveSchema.parse(await req.json())

    const carrier = await db.carrier.findUnique({
      where: { id },
      include: { documents: { select: { type: true, status: true } } },
    })
    if (!carrier) throw ApiError.notFound('Carrier not found')
    if (carrier.status === 'APPROVED') throw ApiError.conflict('Carrier is already approved')
    if (carrier.status === 'REJECTED') throw ApiError.conflict('A rejected application cannot be approved')

    const docTypes = new Set(carrier.documents.map((d) => d.type))
    const missing = (['MC_AUTHORITY', 'INSURANCE_CERT'] as const).filter((t) => !docTypes.has(t))
    if (missing.length > 0) {
      throw ApiError.unprocessable('Cannot approve — required documents missing', { missing })
    }

    const existingUser = await db.user.findFirst({ where: { carrierId: id }, select: { id: true } })
    if (existingUser) throw ApiError.conflict('A login already exists for this carrier')

    const tempPassword = generateTempPassword()
    const passwordHash = await bcrypt.hash(tempPassword, 12)

    const result = await db.$transaction(async (tx) => {
      const updated = await tx.carrier.update({
        where: { id },
        data: {
          status: 'APPROVED',
          insuranceExpiry: body.insuranceExpiry,
          reviewedById: admin.sub,
          reviewedAt: new Date(),
          notes: body.notes ?? carrier.notes,
        },
        select: { id: true, legalName: true, email: true, mcNumber: true },
      })

      const user = await tx.user.create({
        data: {
          email: carrier.email,
          passwordHash,
          name: carrier.legalName,
          role: 'CARRIER',
          carrierId: id,
        },
        select: { id: true, email: true },
      })

      // Mark uploaded authority/insurance docs as verified by this sign-off.
      await tx.carrierDocument.updateMany({
        where: { carrierId: id, type: { in: ['MC_AUTHORITY', 'INSURANCE_CERT'] }, status: { in: ['UPLOADED', 'PENDING'] } },
        data: { status: 'PROCESSED', reviewedById: admin.sub, reviewedAt: new Date() },
      })

      return { carrier: updated, user }
    })

    await audit({
      actorId: admin.sub,
      actorRole: admin.role,
      action: 'carrier.approve',
      entityType: 'Carrier',
      entityId: id,
      metadata: { mcNumber: carrier.mcNumber, insuranceExpiry: body.insuranceExpiry, provisionedUserId: result.user.id },
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        userId: result.user.id,
        title: `Welcome to Lanebook, ${result.carrier.legalName}`,
        body: 'Your carrier account is approved. Sign in with the temporary credentials provided by ops — you will see tendered loads and rate confirmations here.',
        level: 'SUCCESS',
        metadata: { carrierId: id },
      },
      idempotencyKey: `carrier-approved-user:${id}`,
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        adminBroadcast: true,
        title: 'Carrier approved',
        body: `${result.carrier.legalName} (MC ${result.carrier.mcNumber}) approved by ops — portal login provisioned.`,
        level: 'SUCCESS',
        metadata: { carrierId: id },
      },
      idempotencyKey: `carrier-approved-admin:${id}`,
    })

    return ok({
      id: result.carrier.id,
      status: 'APPROVED',
      login: { email: result.user.email, tempPassword },
    })
  } catch (error) {
    return fail(error)
  }
}
