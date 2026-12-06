'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState, PageHeader, RouteLine, StatusBadge, StatCard, fmtDate, fmtDateTime, fmtMoney } from '@/components/lanebook/shared'
import { api, ApiClientError } from '@/lib/api-client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Banknote, CheckCircle2, Clock, Loader2, Wallet } from 'lucide-react'
import { useState } from 'react'

// ── Types ────────────────────────────────────────────────────

interface AddressJson {
  city: string
  state: string
}

interface SettlementRow {
  id: string
  number: string
  amount: number
  currency: string
  status: 'PENDING' | 'PAID'
  method: string | null
  reference: string | null
  notes: string | null
  paidAt: string | null
  createdAt: string
  shipment: {
    id: string
    number: string
    status: string
    origin: AddressJson
    destination: AddressJson
    commodity: string
    customerRate: number
    deliveredAt: string | null
    podReceivedAt: string | null
  }
  carrier: {
    legalName: string
    mcNumber: string
  }
}

interface SettlementsPayload {
  settlements: SettlementRow[]
  totals: {
    totalCount: number
    totalAmount: number
    pendingCount: number
    pendingAmount: number
    paidCount: number
    paidAmount: number
  }
}

function SettlementMoney({ row }: { row: SettlementRow }) {
  return (
    <div className="text-right">
      <p className="text-base font-semibold text-stone-900">{fmtMoney(row.amount)}</p>
      <p className="text-[11px] text-stone-400">
        {row.status === 'PAID' && row.paidAt ? `paid ${fmtDate(row.paidAt)}` : 'payout due'}
      </p>
    </div>
  )
}

function SettlementDetailLine({ row }: { row: SettlementRow }) {
  return (
    <p className="mt-1 text-xs text-stone-500">
      {row.shipment.commodity}
      {row.shipment.deliveredAt ? ` · delivered ${fmtDate(row.shipment.deliveredAt)}` : ''}
      {row.shipment.podReceivedAt ? ` · POD ${fmtDate(row.shipment.podReceivedAt)}` : ''}
      {` · accrued ${fmtDate(row.createdAt)}`}
    </p>
  )
}

// ── Carrier view ─────────────────────────────────────────────

export function CarrierSettlements() {
  const { data, isLoading } = useQuery({
    queryKey: ['settlements'],
    queryFn: () => api<SettlementsPayload>('/settlements'),
    refetchInterval: 30_000,
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  const rows = data?.settlements ?? []
  const totals = data?.totals

  return (
    <div className="space-y-6">
      <PageHeader title="Settlements" description="Payouts for your delivered freight — accrued on POD, paid by ops." />

      <div className="lb-stagger grid gap-4 sm:grid-cols-3">
        <StatCard label="Pending payout" value={fmtMoney(totals?.pendingAmount ?? 0)} icon={Clock} hint={`${totals?.pendingCount ?? 0} awaiting payment`} />
        <StatCard label="Paid out" value={fmtMoney(totals?.paidAmount ?? 0)} icon={CheckCircle2} hint={`${totals?.paidCount ?? 0} settlements paid`} />
        <StatCard label="Total earned" value={fmtMoney(totals?.totalAmount ?? 0)} icon={Wallet} hint="All settlements, all time" />
      </div>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Payout records ({rows.length})</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {rows.length === 0 ? (
            <EmptyState
              title="No settlements yet"
              description="When a load you carried is delivered (POD filed), the payout is accrued here automatically."
              icon={Banknote}
            />
          ) : (
            <div className="max-h-96 divide-y divide-stone-100 overflow-y-auto">
              {rows.map((s) => (
                <div key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{s.number}</span>
                      <StatusBadge status={s.status} kind="settlement" />
                      <Badge variant="outline" className="border-stone-200 text-stone-600">{s.shipment.number}</Badge>
                      {s.method && <Badge variant="outline" className="border-stone-200 text-stone-500">{s.method}</Badge>}
                    </div>
                    <RouteLine className="mt-1.5" origin={`${s.shipment.origin.city}, ${s.shipment.origin.state}`} destination={`${s.shipment.destination.city}, ${s.shipment.destination.state}`} />
                    <SettlementDetailLine row={s} />
                    {s.status === 'PAID' && (s.reference || s.notes) && (
                      <p className="mt-1 text-[11px] text-stone-400">
                        {s.reference ? `Ref ${s.reference}` : ''}
                        {s.reference && s.notes ? ' · ' : ''}
                        {s.notes ?? ''}
                      </p>
                    )}
                  </div>
                  <SettlementMoney row={s} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ── Admin view ───────────────────────────────────────────────

const PAY_METHODS = ['ACH', 'CHECK', 'WIRE', 'OTHER'] as const

function MarkPaidDialog({ row, onClose }: { row: SettlementRow; onClose: () => void }) {
  const qc = useQueryClient()
  const [method, setMethod] = useState<string>('ACH')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')

  const markPaid = useMutation({
    mutationFn: () =>
      api(`/admin/settlements/${row.id}/mark-paid`, {
        method: 'POST',
        json: {
          method: method as (typeof PAY_METHODS)[number],
          reference: reference.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success(`${row.number} marked paid — $${row.amount.toLocaleString()} to ${row.carrier.legalName}`)
      qc.invalidateQueries({ queryKey: ['settlements'] })
      qc.invalidateQueries({ queryKey: ['notifications'] })
      onClose()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Mark-paid failed'),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark {row.number} paid</DialogTitle>
          <DialogDescription>
            Records the payout of {fmtMoney(row.amount)} to {row.carrier.legalName} for {row.shipment.number}. The carrier is notified instantly.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="payMethod">Payment method</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger id="payMethod" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAY_METHODS.map((m) => (
                  <SelectItem key={m} value={m}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payRef">Reference (txn / check no.)</Label>
            <Input id="payRef" placeholder="e.g. WIR-88214 or CHK-1042" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payNotes">Notes (optional)</Label>
            <Textarea id="payNotes" rows={2} placeholder="Weekly batch payout — freight week 46" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => markPaid.mutate()} disabled={markPaid.isPending} className="bg-emerald-600 text-white hover:bg-emerald-700">
            {markPaid.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Confirm payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type SettlementFilter = 'ALL' | 'PENDING' | 'PAID'

export function AdminSettlements() {
  const [filter, setFilter] = useState<SettlementFilter>('ALL')
  const [marking, setMarking] = useState<SettlementRow | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['settlements'],
    queryFn: () => api<SettlementsPayload>('/settlements'),
    refetchInterval: 30_000,
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  const rows = (data?.settlements ?? []).filter((s) => filter === 'ALL' || s.status === filter)
  const totals = data?.totals

  const FILTERS: Array<{ key: SettlementFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: totals?.totalCount ?? 0 },
    { key: 'PENDING', label: 'Pending', count: totals?.pendingCount ?? 0 },
    { key: 'PAID', label: 'Paid', count: totals?.paidCount ?? 0 },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settlements"
        description="Carrier payouts — accrued automatically when freight lands, paid out here."
      />

      <div className="lb-stagger grid gap-4 sm:grid-cols-3">
        <StatCard label="Pending payouts" value={fmtMoney(totals?.pendingAmount ?? 0)} icon={Clock} hint={`${totals?.pendingCount ?? 0} awaiting payment`} />
        <StatCard label="Paid to carriers" value={fmtMoney(totals?.paidAmount ?? 0)} icon={CheckCircle2} hint={`${totals?.paidCount ?? 0} settlements paid`} />
        <StatCard label="Settled volume" value={fmtMoney(totals?.totalAmount ?? 0)} icon={Banknote} hint={`${totals?.totalCount ?? 0} records, all time`} />
      </div>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base">Payout records</CardTitle>
          <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === f.key ? 'bg-stone-900 text-white' : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                {f.label} ({f.count})
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {rows.length === 0 ? (
            <EmptyState
              title={filter === 'ALL' ? 'No settlements yet' : `No ${filter.toLowerCase()} settlements`}
              description="Payouts accrue automatically when a shipment reaches DELIVERED or a POD is filed."
              icon={Banknote}
            />
          ) : (
            <div className="max-h-96 divide-y divide-stone-100 overflow-y-auto">
              {rows.map((s) => (
                <div key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{s.number}</span>
                      <StatusBadge status={s.status} kind="settlement" />
                      <Badge variant="outline" className="border-stone-200 text-stone-600">{s.carrier.legalName}</Badge>
                      <Badge variant="outline" className="border-stone-200 font-mono text-[10px] text-stone-400">MC {s.carrier.mcNumber}</Badge>
                    </div>
                    <RouteLine className="mt-1.5" origin={`${s.shipment.origin.city}, ${s.shipment.origin.state}`} destination={`${s.shipment.destination.city}, ${s.shipment.destination.state}`} />
                    <SettlementDetailLine row={s} />
                    {s.status === 'PAID' && (s.method || s.reference) && (
                      <p className="mt-1 text-[11px] text-stone-400">
                        {s.method ?? ''} {s.reference ? `· Ref ${s.reference}` : ''} · paid {fmtDateTime(s.paidAt)}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <SettlementMoney row={s} />
                    {s.status === 'PENDING' && (
                      <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => setMarking(s)}>
                        <CheckCircle2 className="h-4 w-4" /> Mark paid
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {marking && <MarkPaidDialog row={marking} onClose={() => setMarking(null)} />}
    </div>
  )
}
