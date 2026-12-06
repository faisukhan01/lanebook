'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState, PageHeader, RouteLine, StatusBadge, StatCard, fmtDateTime, fmtMoney } from '@/components/lanebook/shared'
import { ChartCard, PortalDonutChart, PortalTrendChart, statusDistribution, weeklySeries } from '@/components/lanebook/portal-charts'
import { api, ApiClientError } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Boxes, CircleDollarSign, FileText, Loader2, PackageCheck, ScrollText, Truck } from 'lucide-react'
import { useMemo, useState } from 'react'

// ── Types ────────────────────────────────────────────────────

interface AddressJson {
  city: string
  state: string
}

interface QuoteRow {
  id: string
  number: string
  status: string
  customer: string
  origin: AddressJson
  destination: AddressJson
  equipmentType: string
  commodity: string
  weightLbs: number | null
  pickupDate: string | null
  quotedRate: string | null
  validUntil: string | null
  createdAt: string
}

interface ShipmentRow {
  id: string
  number: string
  status: string
  customer: string
  carrier: string | null
  origin: AddressJson
  destination: AddressJson
  equipmentType: string
  commodity: string
  customerRate: string
  createdAt: string
  openRateCon: { id: string; number: string; status: string; rate: string; carrierId: string } | null
}

interface CarrierOption {
  id: string
  legalName: string
  mcNumber: string
  status: string
}

interface Overview {
  quotesPending: number
  shipmentsActive: number
  deliveredThisMonth: number
  carriers: { approved: number; pending: number }
  revenue: { booked: number; delivered: number }
  recentEvents: Array<{ id: string; number: string; type: string; description: string; createdAt: string }>
}

const NEXT_STATUSES: Record<string, Array<{ value: string; label: string }>> = {
  BOOKED: [{ value: 'CANCELLED', label: 'Cancel shipment' }],
  DISPATCHED: [{ value: 'PICKED_UP', label: 'Confirm pickup' }],
  PICKED_UP: [{ value: 'IN_TRANSIT', label: 'Mark in transit' }],
  IN_TRANSIT: [{ value: 'AT_DELIVERY', label: 'Arrived at delivery' }],
  AT_DELIVERY: [{ value: 'DELIVERED', label: 'Confirm delivery' }],
  DELIVERED: [{ value: 'POD_RECEIVED', label: 'File POD' }],
}

// ── Overview ─────────────────────────────────────────────────

export function AdminOverview() {
  const navigate = useAppStore((s) => s.navigate)
  const { data, isLoading } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => api<Overview>('/admin/overview'),
    refetchInterval: 30_000,
  })
  const { data: shipments } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<ShipmentRow[]>('/shipments'),
  })

  const revenueSeries = useMemo(
    () => weeklySeries(shipments ?? [], (s) => s.createdAt, (s) => Number(s.customerRate ?? 0)),
    [shipments],
  )
  const fleetDist = useMemo(() => statusDistribution(shipments ?? [], (s) => s.status), [shipments])

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Operations Overview" description="The control tower — every number here is live from the audit stream." />

      <div className="lb-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Quotes pending" value={data.quotesPending} icon={ScrollText} hint="Waiting for pricing" />
        <StatCard label="Active shipments" value={data.shipmentsActive} icon={Truck} hint="Booked → in transit" />
        <StatCard label="Delivered (MTD)" value={data.deliveredThisMonth} icon={PackageCheck} hint="Calendar month" />
        <StatCard
          label="Carriers"
          value={`${data.carriers.approved} / ${data.carriers.pending}`}
          icon={Boxes}
          hint="Approved / pending review"
        />
      </div>

      <div className="lb-stagger grid gap-4 sm:grid-cols-2">
        <StatCard label="Revenue booked" value={fmtMoney(data.revenue.booked)} icon={CircleDollarSign} hint="All non-cancelled shipments" />
        <StatCard label="Revenue delivered" value={fmtMoney(data.revenue.delivered)} icon={CircleDollarSign} hint="Delivered + POD filed" />
      </div>

      <div className="lb-stagger grid gap-5 lg:grid-cols-5">
        <ChartCard title="Revenue trend" hint="Booked revenue per week — last 8 weeks" className="lg:col-span-3">
          <PortalTrendChart data={revenueSeries} formatter={(v) => fmtMoney(v)} ariaLabel="Revenue trend for the last 8 weeks" />
        </ChartCard>
        <ChartCard title="Fleet status" hint="Every shipment by lifecycle stage" className="lg:col-span-2">
          <PortalDonutChart data={fleetDist} ariaLabel="Shipments by status" />
        </ChartCard>
      </div>

      <div className="lb-stagger grid gap-5 lg:grid-cols-2">
        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Live event stream</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {data.recentEvents.length === 0 ? (
              <EmptyState title="No events yet" icon={FileText} />
            ) : (
              <div className="divide-y divide-stone-100">
                {data.recentEvents.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => navigate('shipments')}
                    className="flex w-full lb-row items-start justify-between gap-3 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm text-stone-800">{e.description}</p>
                      <p className="mt-0.5 text-xs text-stone-400">
                        <span className="font-mono">{e.number}</span> · {fmtDateTime(e.createdAt)}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 border-stone-200 text-[11px] text-stone-600">
                      {e.type.replaceAll('_', ' ').toLowerCase()}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 pt-0">
            <Button variant="outline" className="justify-start" onClick={() => navigate('quote-queue')}>
              <ScrollText className="h-4 w-4 text-amber-600" /> Price pending quotes ({data.quotesPending})
            </Button>
            <Button variant="outline" className="justify-start" onClick={() => navigate('shipments')}>
              <Truck className="h-4 w-4 text-amber-600" /> Manage shipments
            </Button>
            <Button variant="outline" className="justify-start" onClick={() => navigate('carriers')}>
              <Boxes className="h-4 w-4 text-amber-600" /> Carrier onboarding ({data.carriers.pending} pending)
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ── Quote queue ──────────────────────────────────────────────

export function AdminQuoteQueue() {
  const qc = useQueryClient()
  const [priceQuote, setPriceQuote] = useState<QuoteRow | null>(null)
  const [rate, setRate] = useState('')
  const [cost, setCost] = useState('')
  const [days, setDays] = useState('7')
  const [notes, setNotes] = useState('')

  const { data: quotes, isLoading } = useQuery({
    queryKey: ['admin-quotes'],
    queryFn: () => api<QuoteRow[]>('/quotes'),
  })

  const pending = useMemo(() => (quotes ?? []).filter((q) => q.status === 'SUBMITTED'), [quotes])
  const others = useMemo(() => (quotes ?? []).filter((q) => q.status !== 'SUBMITTED'), [quotes])

  const margin = useMemo(() => {
    const r = Number(rate)
    const c = Number(cost)
    if (!r || !c || r <= 0) return null
    return (((r - c) / r) * 100).toFixed(1)
  }, [rate, cost])

  const price = useMutation({
    mutationFn: () =>
      api(`/quotes/${priceQuote!.id}/price`, {
        method: 'POST',
        json: {
          quotedRate: Number(rate),
          costRate: cost ? Number(cost) : undefined,
          validUntil: new Date(Date.now() + Number(days) * 86400000).toISOString(),
          internalNotes: notes || undefined,
        },
      }),
    onSuccess: () => {
      toast.success(`${priceQuote!.number} priced and issued to customer`)
      setPriceQuote(null)
      setRate('')
      setCost('')
      setNotes('')
      qc.invalidateQueries({ queryKey: ['admin-quotes'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Could not price quote'),
  })

  const openPricing = (q: QuoteRow) => {
    setPriceQuote(q)
    setRate('')
    setCost('')
    setDays('7')
    setNotes('')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Quote Queue" description="Price incoming requests — margin is computed automatically." />
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Awaiting pricing ({pending.length})</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
            </div>
          ) : pending.length === 0 ? (
            <EmptyState title="Queue is clear" description="New customer quote requests will appear here." icon={ScrollText} />
          ) : (
            <div className="divide-y divide-stone-100">
              {pending.map((q) => (
                <div key={q.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{q.number}</span>
                      <StatusBadge status={q.status} kind="quote" />
                      <Badge variant="outline" className="border-stone-200 text-stone-600">{q.customer}</Badge>
                    </div>
                    <RouteLine className="mt-1.5" origin={`${q.origin.city}, ${q.origin.state}`} destination={`${q.destination.city}, ${q.destination.state}`} />
                    <p className="mt-1 text-xs text-stone-500">
                      {q.commodity}
                      {q.weightLbs ? ` · ${q.weightLbs.toLocaleString()} lbs` : ''} · submitted {fmtDateTime(q.createdAt)}
                    </p>
                  </div>
                  <Button size="sm" className="shrink-0 bg-amber-600 text-white hover:bg-amber-700" onClick={() => openPricing(q)}>
                    Price &amp; issue
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Recently processed</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="divide-y divide-stone-100">
            {others.slice(0, 8).map((q) => (
              <div key={q.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-stone-700">{q.number}</span>
                    <StatusBadge status={q.status} kind="quote" />
                  </div>
                  <RouteLine className="mt-1" origin={`${q.origin.city}, ${q.origin.state}`} destination={`${q.destination.city}, ${q.destination.state}`} />
                </div>
                <span className="shrink-0 text-sm font-medium text-stone-700">{q.quotedRate ? fmtMoney(q.quotedRate) : '—'}</span>
              </div>
            ))}
            {others.length === 0 && <p className="py-6 text-center text-sm text-stone-400">Nothing processed yet.</p>}
          </div>
        </CardContent>
      </Card>

      {/* Pricing dialog */}
      <Dialog open={!!priceQuote} onOpenChange={(open) => !open && setPriceQuote(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Price {priceQuote?.number}</DialogTitle>
            <DialogDescription>
              {priceQuote && `${priceQuote.commodity} — ${priceQuote.origin.city}, ${priceQuote.origin.state} → ${priceQuote.destination.city}, ${priceQuote.destination.state}`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Customer rate ($)</Label>
                <Input type="number" min={0} placeholder="2650" value={rate} onChange={(e) => setRate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Est. carrier cost ($)</Label>
                <Input type="number" min={0} placeholder="1850" value={cost} onChange={(e) => setCost(e.target.value)} />
              </div>
            </div>
            {margin && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                <span className="text-emerald-800">
                  Projected margin: <span className="font-semibold">{margin}%</span>
                  {Number(rate) > 0 && Number(cost) > 0 && ` · $${(Number(rate) - Number(cost)).toLocaleString()}`}
                </span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Valid for (days)</Label>
                <Input type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Internal notes</Label>
                <Input placeholder="Lane heat, capacity notes…" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPriceQuote(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => price.mutate()}
              disabled={price.isPending || !rate}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {price.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Issue quote
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ── Shipments board ──────────────────────────────────────────

export function AdminShipments() {
  const navigate = useAppStore((s) => s.navigate)
  const qc = useQueryClient()
  const [advanceFor, setAdvanceFor] = useState<ShipmentRow | null>(null)
  const [nextStatus, setNextStatus] = useState('')
  const [reason, setReason] = useState('')
  const [tenderFor, setTenderFor] = useState<ShipmentRow | null>(null)
  const [tenderCarrier, setTenderCarrier] = useState('')
  const [tenderRate, setTenderRate] = useState('')

  const { data: shipments, isLoading } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<ShipmentRow[]>('/shipments'),
  })

  const { data: carriers } = useQuery({
    queryKey: ['admin-carriers'],
    queryFn: () => api<CarrierOption[]>('/admin/carriers'),
    enabled: !!tenderFor,
  })

  const approvedCarriers = useMemo(() => (carriers ?? []).filter((c) => c.status === 'APPROVED'), [carriers])

  const tender = useMutation({
    mutationFn: () =>
      api(`/shipments/${tenderFor!.id}/rate-confirmations`, {
        method: 'POST',
        json: { carrierId: tenderCarrier, rate: Number(tenderRate), send: true },
      }),
    onSuccess: () => {
      toast.success(`${tenderFor!.number} tendered — carrier notified`)
      setTenderFor(null)
      setTenderCarrier('')
      setTenderRate('')
      qc.invalidateQueries({ queryKey: ['shipments'] })
      qc.invalidateQueries({ queryKey: ['rate-confirms'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Tender failed'),
  })

  const advance = useMutation({
    mutationFn: () =>
      api(`/shipments/${advanceFor!.id}/advance`, {
        method: 'POST',
        json: { to: nextStatus, reason: reason || undefined },
      }),
    onSuccess: () => {
      toast.success(`${advanceFor!.number} → ${nextStatus.replaceAll('_', ' ').toLowerCase()}`)
      setAdvanceFor(null)
      setNextStatus('')
      setReason('')
      qc.invalidateQueries({ queryKey: ['shipments'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Transition rejected'),
  })

  const openAdvance = (s: ShipmentRow) => {
    setAdvanceFor(s)
    const options = NEXT_STATUSES[s.status] ?? []
    setNextStatus(options[0]?.value ?? '')
    setReason('')
  }

  const openTender = (s: ShipmentRow) => {
    setTenderFor(s)
    setTenderCarrier('')
    setTenderRate('')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Shipments" description="Drive the lifecycle — transitions are validated against the state machine." />
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
            </div>
          ) : (shipments ?? []).length === 0 ? (
            <div className="p-4">
              <EmptyState title="No shipments yet" icon={Truck} />
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {shipments!.map((s) => {
                const options = NEXT_STATUSES[s.status] ?? []
                const terminal = !options.length
                return (
                  <div key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <button className="min-w-0 text-left" onClick={() => navigate('shipment-detail', s.id)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900 hover:underline">{s.number}</span>
                        <StatusBadge status={s.status} />
                        <Badge variant="outline" className="border-stone-200 text-stone-600">{s.customer}</Badge>
                        {s.carrier && <Badge variant="outline" className="border-stone-200 text-stone-600">{s.carrier}</Badge>}
                        {s.openRateCon?.status === 'SENT' && <StatusBadge status="SENT" kind="rateconf" />}
                        {s.openRateCon?.status === 'DRAFT' && <StatusBadge status="DRAFT" kind="rateconf" />}
                      </div>
                      <RouteLine className="mt-1.5" origin={`${s.origin.city}, ${s.origin.state}`} destination={`${s.destination.city}, ${s.destination.state}`} />
                      <p className="mt-1 text-xs text-stone-500">
                        {s.commodity} · customer rate {fmtMoney(s.customerRate)}
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => navigate('shipment-detail', s.id)}>
                        Detail
                      </Button>
                      {s.status === 'BOOKED' && !s.openRateCon && (
                        <Button size="sm" variant="outline" className="border-amber-300 text-amber-800 hover:bg-amber-50" onClick={() => openTender(s)}>
                          Tender
                        </Button>
                      )}
                      {!terminal && (
                        <Button size="sm" className="bg-amber-600 text-white hover:bg-amber-700" onClick={() => openAdvance(s)}>
                          Advance
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Advance dialog */}
      <Dialog open={!!advanceFor} onOpenChange={(open) => !open && setAdvanceFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Advance {advanceFor?.number}</DialogTitle>
            <DialogDescription>Transitions are validated server-side against the lifecycle state machine.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label>Next status</Label>
              <Select value={nextStatus} onValueChange={setNextStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Select transition" />
                </SelectTrigger>
                <SelectContent>
                  {(NEXT_STATUSES[advanceFor?.status ?? ''] ?? []).map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {nextStatus === 'CANCELLED' && (
              <div className="space-y-1.5">
                <Label>Cancellation reason (required)</Label>
                <Textarea placeholder="Tender cancelled by customer, capacity failure…" value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
            )}
            <div className="flex items-center gap-2 text-xs text-stone-400">
              <ArrowRight className="h-3.5 w-3.5" />
              {advanceFor?.status} → {nextStatus.replaceAll('_', ' ') || '…'}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdvanceFor(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => advance.mutate()}
              disabled={advance.isPending || !nextStatus || (nextStatus === 'CANCELLED' && !reason)}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {advance.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Apply transition
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tender dialog */}
      <Dialog open={!!tenderFor} onOpenChange={(open) => !open && setTenderFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tender {tenderFor?.number}</DialogTitle>
            <DialogDescription>
              Send a rate confirmation to an approved carrier — they accept or decline from their portal.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label>Carrier</Label>
              <Select value={tenderCarrier} onValueChange={setTenderCarrier}>
                <SelectTrigger>
                  <SelectValue placeholder="Select approved carrier" />
                </SelectTrigger>
                <SelectContent>
                  {approvedCarriers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.legalName} · MC {c.mcNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {approvedCarriers.length === 0 && (
                <p className="text-xs text-amber-700">No approved carriers — approve an application in the Carrier Network page first.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Carrier rate ($)</Label>
              <Input type="number" min={0} placeholder="1850" value={tenderRate} onChange={(e) => setTenderRate(e.target.value)} />
              {tenderFor && Number(tenderRate) > 0 && (
                <p className="text-xs text-stone-500">
                  Customer pays {fmtMoney(tenderFor.customerRate)} · margin{' '}
                  <span className="font-medium text-stone-700">
                    {((((Number(tenderFor.customerRate) - Number(tenderRate)) / Number(tenderFor.customerRate)) * 100) || 0).toFixed(1)}%
                  </span>
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTenderFor(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => tender.mutate()}
              disabled={tender.isPending || !tenderCarrier || !Number(tenderRate)}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {tender.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Send rate con
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ── AI Document Desk (Slice 4) ───────────────────────────────

interface ExtractionItem {
  id: string
  type: string
  fileName: string
  fileKey: string
  docStatus: string
  createdAt: string
  shipment: { id: string; number: string; status: string; customer: string }
  extraction: {
    id: string
    engine: string
    status: string
    confidence: number | null
    documentType: string | null
    summary: string | null
    fields: Record<string, string | number | boolean | null> | null
    error: string | null
    reviewedAt: string | null
  } | null
}

interface ExtractionFeed {
  summary: { pending: number; needsReview: number; completed: number; failed: number }
  items: ExtractionItem[]
}

const DESK_FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'NEEDS_REVIEW', label: 'Needs review' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'RUNNING', label: 'Running' },
]

const EXTRACTION_STATUS_BADGE: Record<string, string> = {
  PENDING: 'border-stone-300 bg-stone-100 text-stone-600',
  RUNNING: 'border-violet-200 bg-violet-100 text-violet-800',
  COMPLETED: 'border-emerald-200 bg-emerald-100 text-emerald-800',
  NEEDS_REVIEW: 'border-amber-300 bg-amber-100 text-amber-800',
  FAILED: 'border-red-200 bg-red-100 text-red-700',
}

const DESK_FIELD_LABELS: Record<string, string> = {
  bolNumber: 'BOL #',
  invoiceNumber: 'Invoice #',
  rcNumber: 'Rate con #',
  signedBy: 'Signed by',
  shipper: 'Shipper',
  consignee: 'Consignee',
  pickupLocation: 'Pickup',
  deliveryLocation: 'Delivery',
  origin: 'Origin',
  destination: 'Destination',
  commodity: 'Commodity',
  pieces: 'Pieces',
  receivedPieces: 'Received pieces',
  weightLbs: 'Weight (lbs)',
  totalAmount: 'Total',
  rateAmount: 'Rate',
  currency: 'Currency',
  deliveryDate: 'Delivery date',
  pickupDate: 'Pickup date',
  invoiceDate: 'Invoice date',
  carrierName: 'Carrier',
  customerName: 'Customer',
  conditionNotes: 'Condition',
  exceptions: 'Exceptions',
  signaturePresent: 'Signature',
  paymentTerms: 'Terms',
  trailerNumber: 'Trailer #',
  sealNumber: 'Seal #',
}

function deskFieldLabel(key: string): string {
  return (
    DESK_FIELD_LABELS[key] ??
    key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
  )
}

function deskFieldValue(v: string | number | boolean | null): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return String(v)
}

export function AdminExtractions() {
  const navigate = useAppStore((s) => s.navigate)
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('NEEDS_REVIEW')
  const [correctItem, setCorrectItem] = useState<ExtractionItem | null>(null)
  const [correctRows, setCorrectRows] = useState<{ key: string; value: string }[]>([])
  const [rejectItem, setRejectItem] = useState<ExtractionItem | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const { data: feed, isLoading } = useQuery({
    queryKey: ['admin-extractions', statusFilter],
    queryFn: () => {
      const qs = statusFilter ? `?status=${statusFilter}` : ''
      return api<ExtractionFeed>(`/admin/extractions${qs}`)
    },
    refetchInterval: 10_000,
  })

  const review = useMutation({
    mutationFn: (input: {
      id: string
      action: 'approve' | 'correct' | 'reject'
      fields?: Record<string, string>
      reason?: string
    }) => {
      const { id, ...body } = input
      return api(`/admin/extractions/${id}/review`, { method: 'POST', json: body })
    },
    onSuccess: (_d, input) => {
      toast.success(
        input.action === 'approve'
          ? 'Extraction approved'
          : input.action === 'correct'
            ? 'Corrections saved — document processed'
            : 'Extraction rejected and archived',
      )
      setCorrectItem(null)
      setRejectItem(null)
      qc.invalidateQueries({ queryKey: ['admin-extractions'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Review failed'),
  })

  const summary = feed?.summary

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Document Desk"
        description="Every uploaded shipment document, read by the AI extraction pipeline. High-confidence reads are auto-processed; the rest wait here for a human."
      />

      <div className="lb-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Needs review" value={summary?.needsReview ?? 0} icon={ScrollText} hint="Below confidence bar" />
        <StatCard label="Auto-processed" value={summary?.completed ?? 0} icon={PackageCheck} hint="Accepted by AI" />
        <StatCard label="Failed" value={summary?.failed ?? 0} icon={CircleDollarSign} hint="Model or file errors" />
        <StatCard label="In pipeline" value={summary?.pending ?? 0} icon={Loader2} hint="Queued or running" />
      </div>

      <div className="flex flex-wrap gap-2">
        {DESK_FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={statusFilter === f.value ? 'default' : 'outline'}
            className={statusFilter === f.value ? 'bg-stone-900 text-white hover:bg-stone-800' : ''}
            onClick={() => setStatusFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
            </div>
          ) : !feed || feed.items.length === 0 ? (
            <EmptyState
              title="Nothing in this bucket"
              description="Upload documents from any shipment detail page and the AI pipeline will pick them up here."
            />
          ) : (
            <div className="divide-y divide-stone-100">
              {feed.items.map((item) => {
                const ex = item.extraction
                const fields = Object.entries(ex?.fields ?? {}).filter(
                  ([, v]) => v !== null && v !== undefined && v !== '',
                )
                return (
                  <div key={item.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start gap-3">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-stone-800">{item.fileName}</span>
                          <Badge variant="outline" className="border-stone-300 bg-stone-50 text-stone-600">
                            {item.type}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={EXTRACTION_STATUS_BADGE[ex?.status ?? 'PENDING'] ?? EXTRACTION_STATUS_BADGE.PENDING}
                          >
                            {ex?.status ?? 'PENDING'}
                          </Badge>
                          {ex?.confidence !== null && ex?.confidence !== undefined && (
                            <Badge
                              variant="outline"
                              className={
                                ex.confidence >= 0.75
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-amber-300 bg-amber-50 text-amber-700'
                              }
                            >
                              {Math.round(ex.confidence * 100)}% confidence
                            </Badge>
                          )}
                        </div>
                        <button
                          type="button"
                          className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline"
                          onClick={() => navigate('shipment-detail', item.shipment.id)}
                        >
                          {item.shipment.number} · {item.shipment.customer} <ArrowRight className="h-3 w-3" />
                        </button>
                        {ex?.summary && <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{ex.summary}</p>}
                        {ex?.error && <p className="mt-1.5 text-xs text-red-600">{ex.error}</p>}
                        {fields.length > 0 && (
                          <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                            {fields.map(([k, v]) => (
                              <div key={k} className="flex gap-1.5 text-xs">
                                <dt className="shrink-0 text-stone-500">{deskFieldLabel(k)}:</dt>
                                <dd className="min-w-0 truncate font-medium text-stone-800">{deskFieldValue(v)}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </div>
                      {ex?.status === 'NEEDS_REVIEW' && (
                        <div className="flex shrink-0 gap-2">
                          <Button
                            size="sm"
                            className="h-8 bg-amber-600 text-white hover:bg-amber-700"
                            onClick={() => review.mutate({ id: item.id, action: 'approve' })}
                            disabled={review.isPending}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => {
                              setCorrectItem(item)
                              setCorrectRows(
                                Object.entries(ex.fields ?? {}).map(([key, value]) => ({
                                  key,
                                  value: value === null || value === undefined ? '' : String(value),
                                })),
                              )
                            }}
                          >
                            Correct
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 border-red-200 text-red-600 hover:bg-red-50"
                            onClick={() => {
                              setRejectItem(item)
                              setRejectReason('')
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Correct dialog */}
      <Dialog open={correctItem !== null} onOpenChange={(open) => !open && setCorrectItem(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Correct extraction</DialogTitle>
            <DialogDescription>
              {correctItem?.fileName} — corrected values are stored with confidence 100% and the document is marked processed.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {correctRows.map((row, i) => (
              <div key={row.key} className="grid grid-cols-[140px_1fr] items-center gap-2">
                <Label className="truncate text-xs text-stone-500">{deskFieldLabel(row.key)}</Label>
                <Input
                  className="h-8 text-sm"
                  value={row.value}
                  onChange={(e) =>
                    setCorrectRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, value: e.target.value } : r)))
                  }
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCorrectItem(null)}>
              Cancel
            </Button>
            <Button
              className="bg-amber-600 text-white hover:bg-amber-700"
              disabled={review.isPending}
              onClick={() => {
                const corrected = Object.fromEntries(correctRows.map((r) => [r.key, r.value === '' ? null : r.value]))
                review.mutate({ id: correctItem!.id, action: 'correct', fields: corrected })
              }}
            >
              Save corrections
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject dialog */}
      <Dialog open={rejectItem !== null} onOpenChange={(open) => !open && setRejectItem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject extraction</DialogTitle>
            <DialogDescription>
              {rejectItem?.fileName} — the document is archived and the extraction is marked failed.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Why is this extraction wrong?"
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectItem(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={review.isPending || rejectReason.trim().length < 3}
              onClick={() => review.mutate({ id: rejectItem!.id, action: 'reject', reason: rejectReason })}
            >
              Confirm reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
