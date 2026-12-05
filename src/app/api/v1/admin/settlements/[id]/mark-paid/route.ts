import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, ApiError } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'
import { settlementMarkPaidSchema } from '@/lib/domain/schemas'
import { enqueue } from '@/lib/workflow/engine'
import { audit } from '@/lib/audit'

/**
 * POST /api/v1/admin/settlements/:id/mark-paid — ops records the carrier
 * payout. One atomic transition: PENDING → PAID with payment method,
 * reference and audit trail; the carrier is notified.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('ADMIN')
    const { id } = await params
    const body = settlementMarkPaidSchema.parse(await req.json())

    const settlement = await db.settlement.findUnique({
      where: { id },
      include: { shipment: { select: { id: true, number: true } } },
    })
    if (!settlement) throw ApiError.notFound('Settlement not found')

    const now = new Date()
    const paid = await db.$transaction(async (tx) => {
      const lock = await tx.settlement.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'PAID',
          method: body.method,
          reference: body.reference,
          notes: body.notes,
          paidAt: now,
          paidByAdminId: user.sub,
        },
      })
      if (lock.count === 0) {
        throw ApiError.conflict(`Settlement ${settlement.number} is already paid`)
      }
      return tx.settlement.findUnique({
        where: { id },
        select: { id: true, number: true, amount: true, status: true, method: true, reference: true, paidAt: true },
      })
    })

    await audit({
      actorId: user.sub,
      actorRole: user.role,
      action: 'settlement.mark-paid',
      entityType: 'Settlement',
      entityId: id,
      metadata: {
        number: settlement.number,
        shipmentNumber: settlement.shipment.number,
        amount: Number(settlement.amount),
        method: body.method ?? null,
        reference: body.reference ?? null,
      },
    })

    const carrierUsers = await db.user.findMany({
      where: { carrierId: settlement.carrierId, isActive: true, role: 'CARRIER' },
      select: { id: true },
    })
    for (const u of carrierUsers) {
      await enqueue({
        type: 'notification.send',
        payload: {
          userId: u.id,
          title: `Payout paid — ${settlement.shipment.number}`,
          body: `Settlement ${settlement.number} for shipment ${settlement.shipment.number} has been paid — $${Number(settlement.amount).toLocaleString()}${body.method ? ` via ${body.method}` : ''}${body.reference ? ` (ref ${body.reference})` : ''}.`,
          level: 'SUCCESS',
          metadata: { shipmentId: settlement.shipment.id, settlementId: id },
        },
        idempotencyKey: `settlement-paid:${id}:${u.id}`,
      })
    }

    return ok({
      id: paid!.id,
      number: paid!.number,
      status: paid!.status,
      amount: Number(paid!.amount),
      method: paid!.method,
      reference: paid!.reference,
      paidAt: paid!.paidAt,
    })
  } catch (error) {
    return fail(error)
  }
}
