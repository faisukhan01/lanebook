import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/api/response'
import { requireRole } from '@/lib/auth/session'

/**
 * GET /api/v1/admin/carriers — ops view of the carrier network.
 * Supports `?status=` filtering; returns onboarding pipeline + compliance data.
 */
export async function GET(req: NextRequest) {
  try {
    await requireRole('ADMIN')
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')

    const where = status ? { status: status as never } : {}

    const [carriers, counts] = await Promise.all([
      db.carrier.findMany({
        where,
        orderBy: { submittedAt: 'desc' },
        include: {
          documents: { select: { id: true, type: true, status: true, expiryDate: true } },
          users: { where: { isActive: true }, select: { id: true } },
          _count: { select: { shipments: true, rateConfirmations: true } },
        },
      }),
      db.carrier.groupBy({ by: ['status'], _count: { _all: true } }),
    ])

    const summary = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number | undefined>

    return ok(
      carriers.map((c) => ({
        id: c.id,
        legalName: c.legalName,
        dbaName: c.dbaName,
        mcNumber: c.mcNumber,
        dotNumber: c.dotNumber,
        email: c.email,
        phone: c.phone,
        address: c.address,
        status: c.status,
        insuranceExpiry: c.insuranceExpiry,
        submittedAt: c.submittedAt,
        reviewedAt: c.reviewedAt,
        notes: c.notes,
        hasLogin: c.users.length > 0,
        shipmentCount: c._count.shipments,
        documents: c.documents,
      })),
      {
        total: carriers.length,
        summary: {
          PENDING: summary.PENDING ?? 0,
          UNDER_REVIEW: summary.UNDER_REVIEW ?? 0,
          APPROVED: summary.APPROVED ?? 0,
          REJECTED: summary.REJECTED ?? 0,
          SUSPENDED: summary.SUSPENDED ?? 0,
        },
      },
    )
  } catch (error) {
    return fail(error)
  }
}
