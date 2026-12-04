import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { carrierApplySchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/carriers/apply — public carrier registration.
 * Creates a PENDING application; ops reviews documents before any system
 * access is provisioned (no credentials exist until an admin approves).
 */
export async function POST(req: NextRequest) {
  try {
    const body = carrierApplySchema.parse(await req.json())

    const existing = await db.carrier.findUnique({ where: { mcNumber: body.mcNumber }, select: { id: true, status: true } })
    if (existing) {
      throw ApiError.conflict(
        existing.status === 'REJECTED'
          ? 'An application with this MC number was previously declined — contact ops support'
          : 'A carrier with this MC number already exists in Lanebook',
      )
    }

    const carrier = await db.carrier.create({
      data: {
        legalName: body.legalName,
        dbaName: body.dbaName,
        mcNumber: body.mcNumber,
        dotNumber: body.dotNumber,
        email: body.email.toLowerCase(),
        phone: body.phone,
        address: body.address as never,
        notes: body.notes,
        status: 'PENDING',
      },
      select: { id: true, legalName: true, mcNumber: true },
    })

    await audit({
      action: 'carrier.apply',
      entityType: 'Carrier',
      entityId: carrier.id,
      metadata: { mcNumber: carrier.mcNumber, email: body.email },
    })

    await enqueue({
      type: 'notification.send',
      payload: {
        adminBroadcast: true,
        title: 'New carrier application',
        body: `${carrier.legalName} (MC ${carrier.mcNumber}) applied for onboarding — review documents in the Carrier Network page.`,
        level: 'INFO',
        metadata: { carrierId: carrier.id },
      },
      idempotencyKey: `carrier-applied:${carrier.id}`,
    })

    return ok({ id: carrier.id, legalName: carrier.legalName, mcNumber: carrier.mcNumber }, undefined, 201)
  } catch (error) {
    return fail(error)
  }
}
