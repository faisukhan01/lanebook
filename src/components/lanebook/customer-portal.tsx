'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState, PageHeader, RouteLine, StatusBadge, StatCard, fmtDateTime, fmtMoney } from '@/components/lanebook/shared'
import { ChartCard, PortalDonutChart, PortalTrendChart, statusDistribution, weeklySeries } from '@/components/lanebook/portal-charts'
import { ShipmentDocumentsCard } from '@/components/lanebook/shipment-docs'
import { api, ApiClientError } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  CircleDot,
  FileText,
  Loader2,
  MapPin,
  Navigation,
  Package,
  PlusCircle,
  RadioTower,
  Square,
  Truck,
  XCircle,
} from 'lucide-react'
import { useMemo, useState } from 'react'

// ── Types ────────────────────────────────────────────────────

interface AddressJson {
  city: string
  state: string
  postalCode?: string
}

export interface QuoteRow {
  id: string
  number: string
  status: 'SUBMITTED' | 'QUOTED' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED'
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

export interface ShipmentRow {
  id: string
  number: string
  status: string
  customer: string
  carrier: string | null
  origin: AddressJson
  destination: AddressJson
  equipmentType: string
  commodity: string
  weightLbs: number | null
  pickupDate: string | null
  deliveryDate: string | null
  customerRate: string
  lastPingAt: string | null
  createdAt: string
  eventCount: number
  documentCount: number
}

const EQUIPMENT_LABELS: Record<string, string> = {
  DRY_VAN: 'Dry Van',
  FLATBED: 'Flatbed',
  REEFER: 'Reefer',
  BOX_TRUCK: 'Box Truck',
  INTERMODAL: 'Intermodal',
  POWER_ONLY: 'Power Only',
}

// ── Dashboard ────────────────────────────────────────────────

export function CustomerDashboard() {
  const navigate = useAppStore((s) => s.navigate)

  const { data: shipments, isLoading: ls } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<ShipmentRow[]>('/shipments'),
  })
  const { data: quotes, isLoading: lq } = useQuery({
    queryKey: ['quotes'],
    queryFn: () => api<QuoteRow[]>('/quotes'),
  })

  const active = (shipments ?? []).filter((s) => !['DELIVERED', 'POD_RECEIVED', 'CANCELLED'].includes(s.status))
  const inReview = (quotes ?? []).filter((q) => ['SUBMITTED', 'QUOTED'].includes(q.status))
  const delivered = (shipments ?? []).filter((s) => ['DELIVERED', 'POD_RECEIVED'].includes(s.status))
  const activitySeries = useMemo(
    () => weeklySeries(shipments ?? [], (s) => s.createdAt, () => 1),
    [shipments],
  )
  const quoteDist = useMemo(() => statusDistribution(quotes ?? [], (q) => q.status), [quotes])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Your freight at a glance — quotes in review and shipments on the road."
        actions={
          <Button onClick={() => navigate('new-quote')} className="bg-brand-600 text-white hover:bg-brand-700">
            <PlusCircle className="h-4 w-4" /> Request a Quote
          </Button>
        }
      />

      <div className="lb-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active shipments" value={active.length} icon={Truck} hint="Booked through in-transit" />
        <StatCard label="Quotes in review" value={inReview.length} icon={FileText} hint="Submitted or priced" />
        <StatCard label="Delivered" value={delivered.length} icon={CheckCircle2} hint="All time" />
        <StatCard
          label="Booked value"
          value={fmtMoney((shipments ?? []).reduce((sum, s) => sum + Number(s.customerRate ?? 0), 0))}
          icon={Package}
          hint="Customer-side total"
        />
      </div>

      <div className="lb-stagger grid gap-5 lg:grid-cols-5">
        <ChartCard title="Booking activity" hint="Shipments booked per week — last 8 weeks" className="lg:col-span-3">
          <PortalTrendChart data={activitySeries} ariaLabel="Shipment booking activity for the last 8 weeks" />
        </ChartCard>
        <ChartCard title="Quote outcomes" hint="Every quote by status" className="lg:col-span-2">
          <PortalDonutChart data={quoteDist} ariaLabel="Quotes by status" />
        </ChartCard>
      </div>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Recent shipments</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {ls ? (
            <Loading />
          ) : (shipments ?? []).length === 0 ? (
            <EmptyState
              title="No shipments yet"
              description="Accept a quote or request a new one to start moving freight."
              icon={Truck}
            />
          ) : (
            <ShipmentRows rows={shipments!.slice(0, 5)} />
          )}
        </CardContent>
      </Card>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Recent quotes</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {lq ? (
            <Loading />
          ) : (quotes ?? []).length === 0 ? (
            <EmptyState title="No quotes yet" description="Request your first quote to see pricing here." icon={FileText} />
          ) : (
            <QuoteRows rows={quotes!.slice(0, 5)} onOpen={() => navigate('quotes')} />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-10">
      <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
    </div>
  )
}

// ── New quote ────────────────────────────────────────────────

export function CustomerNewQuote() {
  const navigate = useAppStore((s) => s.navigate)
  const [form, setForm] = useState({
    originCity: '',
    originState: '',
    originPostal: '',
    destCity: '',
    destState: '',
    destPostal: '',
    equipmentType: '',
    commodity: '',
    weightLbs: '',
    pickupDate: '',
    customerNotes: '',
  })

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const create = useMutation({
    mutationFn: () =>
      api<{ number: string }>('/quotes', {
        method: 'POST',
        json: {
          origin: { city: form.originCity, state: form.originState, postalCode: form.originPostal || undefined },
          destination: { city: form.destCity, state: form.destState, postalCode: form.destPostal || undefined },
          equipmentType: form.equipmentType,
          commodity: form.commodity,
          weightLbs: form.weightLbs ? Number(form.weightLbs) : undefined,
          pickupDate: form.pickupDate || undefined,
          customerNotes: form.customerNotes || undefined,
        },
      }),
    onSuccess: (data) => {
      toast.success(`Quote ${data.number} submitted — our ops team will price it shortly.`)
      navigate('quotes')
    },
    onError: (err) => {
      const message = err instanceof ApiClientError ? err.message : 'Could not submit quote'
      toast.error(message)
    },
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.originCity || !form.originState || !form.destCity || !form.destState)
      return toast.error('Origin and destination city/state are required')
    if (!form.equipmentType) return toast.error('Select an equipment type')
    if (!form.commodity) return toast.error('Describe the commodity')
    create.mutate()
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Request a Quote" description="Tell us the lane and the freight — ops will price it and notify you." />
      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-2">
        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-brand-600" /> Route
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_90px_110px]">
              <div className="space-y-1.5">
                <Label>Origin city</Label>
                <Input placeholder="Tracy" value={form.originCity} onChange={set('originCity')} />
              </div>
              <div className="space-y-1.5">
                <Label>State</Label>
                <Input placeholder="CA" value={form.originState} onChange={set('originState')} maxLength={2} />
              </div>
              <div className="space-y-1.5">
                <Label>ZIP</Label>
                <Input placeholder="95376" value={form.originPostal} onChange={set('originPostal')} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_90px_110px]">
              <div className="space-y-1.5">
                <Label>Destination city</Label>
                <Input placeholder="Las Vegas" value={form.destCity} onChange={set('destCity')} />
              </div>
              <div className="space-y-1.5">
                <Label>State</Label>
                <Input placeholder="NV" value={form.destState} onChange={set('destState')} maxLength={2} />
              </div>
              <div className="space-y-1.5">
                <Label>ZIP</Label>
                <Input placeholder="89118" value={form.destPostal} onChange={set('destPostal')} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Pickup date</Label>
                <Input type="date" value={form.pickupDate} onChange={set('pickupDate')} />
              </div>
              <div className="space-y-1.5">
                <Label>Weight (lbs)</Label>
                <Input type="number" min={0} placeholder="42100" value={form.weightLbs} onChange={set('weightLbs')} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="h-4 w-4 text-brand-600" /> Freight
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="space-y-1.5">
              <Label>Equipment type</Label>
              <Select value={form.equipmentType} onValueChange={(v) => setForm((f) => ({ ...f, equipmentType: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Select equipment" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(EQUIPMENT_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Commodity</Label>
              <Input placeholder="Packaged dry goods — palletized" value={form.commodity} onChange={set('commodity')} />
            </div>
            <div className="space-y-1.5">
              <Label>Notes for ops (optional)</Label>
              <Textarea
                placeholder="Appointment constraints, temperature requirements, driver assist…"
                className="min-h-24"
                value={form.customerNotes}
                onChange={set('customerNotes')}
              />
            </div>
            <Separator />
            <div className="flex justify-end">
              <Button type="submit" disabled={create.isPending} className="bg-brand-600 text-white hover:bg-brand-700">
                {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                Submit request
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}

// ── Quotes list ──────────────────────────────────────────────

export function CustomerQuotes() {
  const navigate = useAppStore((s) => s.navigate)
  const qc = useQueryClient()
  const [actionQuote, setActionQuote] = useState<QuoteRow | null>(null)
  const [declineOpen, setDeclineOpen] = useState(false)
  const [declineReason, setDeclineReason] = useState('')

  const { data: quotes, isLoading } = useQuery({
    queryKey: ['quotes'],
    queryFn: () => api<QuoteRow[]>('/quotes'),
  })

  const accept = useMutation({
    mutationFn: (quote: QuoteRow) =>
      api<{ shipmentId: string; shipmentNumber: string }>(`/quotes/${quote.id}/accept`, { method: 'POST' }),
    onSuccess: (data) => {
      toast.success(`Booking ${data.shipmentNumber} confirmed`)
      setActionQuote(null)
      qc.invalidateQueries({ queryKey: ['quotes'] })
      qc.invalidateQueries({ queryKey: ['shipments'] })
      navigate('shipment-detail', data.shipmentId)
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Could not accept quote'),
  })

  const decline = useMutation({
    mutationFn: () => api(`/quotes/${actionQuote!.id}/decline`, { method: 'POST', json: { reason: declineReason || undefined } }),
    onSuccess: () => {
      toast.success('Quote declined')
      setDeclineOpen(false)
      setActionQuote(null)
      setDeclineReason('')
      qc.invalidateQueries({ queryKey: ['quotes'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Could not decline quote'),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Quotes"
        description="Pricing issued by the ops team — accept to convert into a booked shipment."
        actions={
          <Button onClick={() => navigate('new-quote')} variant="outline">
            <PlusCircle className="h-4 w-4" /> New request
          </Button>
        }
      />
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-0">
          {isLoading ? (
            <Loading />
          ) : (quotes ?? []).length === 0 ? (
            <div className="p-4">
              <EmptyState title="No quotes yet" description="Request your first quote to get pricing." icon={FileText} />
            </div>
          ) : (
            <QuoteRows rows={quotes!} onAccept={setActionQuote} onDecline={(q) => { setActionQuote(q); setDeclineOpen(true) }} />
          )}
        </CardContent>
      </Card>

      {/* Accept dialog */}
      <Dialog open={!!actionQuote && !declineOpen} onOpenChange={(open) => !open && setActionQuote(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Accept quote {actionQuote?.number}?</DialogTitle>
            <DialogDescription>
              This converts the quote into a booked shipment at{' '}
              <span className="font-semibold text-stone-800">{fmtMoney(actionQuote?.quotedRate)}</span>. The booking
              is immediate and auditable.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setActionQuote(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => actionQuote && accept.mutate(actionQuote)}
              disabled={accept.isPending}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {accept.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Accept &amp; book
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Decline dialog */}
      <Dialog open={declineOpen} onOpenChange={(open) => { if (!open) { setDeclineOpen(false); setActionQuote(null) } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Decline quote {actionQuote?.number}?</DialogTitle>
            <DialogDescription>Optionally tell ops why — it helps future pricing.</DialogDescription>
          </DialogHeader>
          <Textarea placeholder="Rate above budget, timing doesn't work…" value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeclineOpen(false); setActionQuote(null) }}>
              Keep quote
            </Button>
            <Button onClick={() => decline.mutate()} disabled={decline.isPending} variant="destructive">
              {decline.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
              Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function QuoteRows({
  rows,
  onAccept,
  onDecline,
  onOpen,
}: {
  rows: QuoteRow[]
  onAccept?: (q: QuoteRow) => void
  onDecline?: (q: QuoteRow) => void
  onOpen?: () => void
}) {
  return (
    <div className="divide-y divide-stone-100">
      {rows.map((q) => (
        <div key={q.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{q.number}</span>
              <StatusBadge status={q.status} kind="quote" />
            </div>
            <RouteLine className="mt-1.5" origin={`${q.origin.city}, ${q.origin.state}`} destination={`${q.destination.city}, ${q.destination.state}`} />
            <p className="mt-1 text-xs text-stone-500">
              {EQUIPMENT_LABELS[q.equipmentType] ?? q.equipmentType} · {q.commodity}
              {q.weightLbs ? ` · ${q.weightLbs.toLocaleString()} lbs` : ''} · {fmtDateTime(q.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {q.status === 'QUOTED' && q.quotedRate && (
              <div className="mr-2 text-right">
                <p className="text-sm font-semibold text-stone-900">{fmtMoney(q.quotedRate)}</p>
                <p className="text-[11px] text-stone-400">valid until {fmtDateTime(q.validUntil)}</p>
              </div>
            )}
            {q.status === 'QUOTED' && onAccept && onDecline && (
              <>
                <Button size="sm" variant="outline" onClick={() => onDecline(q)}>
                  Decline
                </Button>
                <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => onAccept(q)}>
                  Accept
                </Button>
              </>
            )}
            {!onAccept && onOpen && (
              <Button size="sm" variant="ghost" onClick={onOpen}>
                View all
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Shipments list ───────────────────────────────────────────

export function CustomerShipments() {
  const navigate = useAppStore((s) => s.navigate)
  const { data: shipments, isLoading } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<ShipmentRow[]>('/shipments'),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Shipments" description="Every load with its full auditable lifecycle." />
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-0">
          {isLoading ? (
            <Loading />
          ) : (shipments ?? []).length === 0 ? (
            <div className="p-4">
              <EmptyState title="No shipments yet" description="Accept a quote to book your first shipment." icon={Truck} />
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {shipments!.map((s) => (
                <button
                  key={s.id}
                  onClick={() => navigate('shipment-detail', s.id)}
                  className="flex w-full lb-row flex-col gap-3 p-4 text-left hover:bg-stone-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{s.number}</span>
                      <StatusBadge status={s.status} />
                      {s.carrier && <Badge variant="outline" className="border-stone-200 text-stone-600">{s.carrier}</Badge>}
                    </div>
                    <RouteLine className="mt-1.5" origin={`${s.origin.city}, ${s.origin.state}`} destination={`${s.destination.city}, ${s.destination.state}`} />
                    <p className="mt-1 text-xs text-stone-500">
                      {s.commodity} · {fmtDateTime(s.createdAt)} · {s.eventCount} events
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm font-semibold text-stone-900">{fmtMoney(s.customerRate)}</p>
                      <p className="text-[11px] text-stone-400">customer rate</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-stone-400" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ── Shipment detail ──────────────────────────────────────────

const STEPS = ['BOOKED', 'DISPATCHED', 'PICKED_UP', 'IN_TRANSIT', 'AT_DELIVERY', 'DELIVERED', 'POD_RECEIVED'] as const
const STEP_LABELS: Record<string, string> = {
  BOOKED: 'Booked',
  DISPATCHED: 'Dispatched',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  AT_DELIVERY: 'At Delivery',
  DELIVERED: 'Delivered',
  POD_RECEIVED: 'POD Filed',
}

interface ShipmentDetail {
  id: string
  number: string
  status: string
  origin: AddressJson
  destination: AddressJson
  equipmentType: string
  commodity: string
  weightLbs: number | null
  pickupDate: string | null
  deliveryDate: string | null
  customerRate: string
  currentLat: number | null
  currentLng: number | null
  lastPingAt: string | null
  carrier: { legalName: string; mcNumber: string; phone?: string } | null
  events: Array<{ id: string; type: string; description: string; createdAt: string; actor?: { name: string } | null }>
  pings: Array<{ lat: number; lng: number; recordedAt: string; speedKph?: number | null }>
}

export function ShipmentDetailView({ id }: { id: string }) {
  const navigate = useAppStore((s) => s.navigate)
  const userRole = useAppStore((s) => s.user?.role)
  const { data: shipment, isLoading } = useQuery({
    queryKey: ['shipment', id],
    queryFn: () => api<ShipmentDetail>(`/shipments/${id}`),
    refetchInterval: 15_000,
  })

  if (isLoading) return <Loading />
  if (!shipment) return <EmptyState title="Shipment not found" />

  const cancelled = shipment.status === 'CANCELLED'
  const currentIdx = STEPS.indexOf(shipment.status as (typeof STEPS)[number])
  const isCustomer = userRole === 'CUSTOMER'
  const isAdmin = userRole === 'ADMIN'

  return (
    <div className="space-y-6">
      <PageHeader
        title={shipment.number}
        description={`${shipment.commodity} · ${EQUIPMENT_LABELS[shipment.equipmentType] ?? shipment.equipmentType}`}
        actions={<Button variant="outline" onClick={() => navigate('shipments')}>Back to shipments</Button>}
      />

      {/* Status stepper */}
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-5">
          {cancelled ? (
            <div className="flex items-center gap-2 text-sm font-medium text-red-600">
              <XCircle className="h-4 w-4" /> This shipment was cancelled.
            </div>
          ) : (
            <div className="flex items-start overflow-x-auto pb-1">
              {STEPS.map((step, i) => {
                const done = i < currentIdx
                const current = i === currentIdx
                return (
                  <div key={step} className="flex min-w-fit items-center">
                    <div className="flex flex-col items-center gap-1.5 px-1">
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : current ? (
                        <CircleDot className="h-5 w-5 text-brand-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-stone-300" />
                      )}
                      <span className={`text-[11px] font-medium ${current ? 'text-brand-700' : done ? 'text-stone-700' : 'text-stone-400'}`}>
                        {STEP_LABELS[step]}
                      </span>
                    </div>
                    {i < STEPS.length - 1 && <div className={`mx-1.5 mb-4 h-0.5 w-6 sm:w-9 ${done ? 'bg-emerald-500' : 'bg-stone-200'}`} />}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Route map */}
        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-600" /> Tracking feed
              </span>
              {shipment.lastPingAt && (
                <span className="text-xs font-normal text-stone-400">last ping {fmtDateTime(shipment.lastPingAt)}</span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <RouteMap pings={shipment.pings} originLabel={`${shipment.origin.city}, ${shipment.origin.state}`} destLabel={`${shipment.destination.city}, ${shipment.destination.state}`} />
            {isAdmin && !cancelled && (
              <DeviceSimulatorControls
                shipmentId={shipment.id}
                shipmentNumber={shipment.number}
                status={shipment.status}
                origin={{ city: shipment.origin.city, state: shipment.origin.state }}
                dest={{ city: shipment.destination.city, state: shipment.destination.state }}
              />
            )}
          </CardContent>
        </Card>

        {/* Freight facts */}
        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Freight details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-0 text-sm">
            <Fact label="Route" value={`${shipment.origin.city}, ${shipment.origin.state} → ${shipment.destination.city}, ${shipment.destination.state}`} />
            <Fact label="Pickup" value={fmtDateTime(shipment.pickupDate)} />
            <Fact label="Delivery" value={fmtDateTime(shipment.deliveryDate)} />
            <Fact label="Weight" value={shipment.weightLbs ? `${shipment.weightLbs.toLocaleString()} lbs` : '—'} />
            <Fact label="Carrier" value={shipment.carrier ? `${shipment.carrier.legalName} (${shipment.carrier.mcNumber})` : 'Pending assignment'} />
            {!isCustomer && <Fact label="Customer rate" value={fmtMoney(shipment.customerRate)} />}
            <Fact label="Documents" value={`${shipment.events.length} lifecycle events`} />
          </CardContent>
        </Card>
      </div>

      {/* Documents & AI extraction */}
      <ShipmentDocumentsCard shipmentId={shipment.id} shipmentStatus={shipment.status} />

      {/* Timeline */}
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Audit timeline</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="space-y-0">
            {shipment.events.map((e, i) => (
              <div key={e.id} className="relative flex gap-4 pb-5">
                {i < shipment.events.length - 1 && <div className="absolute left-[7px] top-5 h-full w-px bg-stone-200" />}
                <div className={`mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${i === 0 ? 'border-brand-500 bg-brand-100' : 'border-stone-300 bg-white'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-stone-800">{e.description}</p>
                  <p className="mt-0.5 text-xs text-stone-400">
                    {fmtDateTime(e.createdAt)}
                    {e.actor?.name ? ` · by ${e.actor.name}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="shrink-0 text-stone-500">{label}</span>
      <span className="text-right font-medium text-stone-800">{value}</span>
    </div>
  )
}

function ShipmentRows({ rows }: { rows: ShipmentRow[] }) {
  const navigate = useAppStore((s) => s.navigate)
  return (
    <div className="divide-y divide-stone-100">
      {rows.map((s) => (
        <button
          key={s.id}
          onClick={() => navigate('shipment-detail', s.id)}
          className="flex w-full lb-row items-center justify-between gap-3 p-4 text-left hover:bg-stone-50"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{s.number}</span>
              <StatusBadge status={s.status} />
            </div>
            <RouteLine className="mt-1" origin={`${s.origin.city}, ${s.origin.state}`} destination={`${s.destination.city}, ${s.destination.state}`} />
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-stone-400" />
        </button>
      ))}
    </div>
  )
}

/** Stylized GPS route visualization — no external tile dependency. */
function RouteMap({ pings, originLabel, destLabel }: { pings: ShipmentDetail['pings']; originLabel: string; destLabel: string }) {
  if (pings.length === 0) {
    return (
      <EmptyState
        title="No GPS pings yet"
        description="Tracking begins once the carrier device starts reporting position."
        icon={MapPin}
      />
    )
  }

  const lats = pings.map((p) => p.lat)
  const lngs = pings.map((p) => p.lng)
  const minLat = Math.min(...lats) - 0.6
  const maxLat = Math.max(...lats) + 0.6
  const minLng = Math.min(...lngs) - 0.6
  const maxLng = Math.max(...lngs) + 0.6
  const W = 560
  const H = 280
  const x = (lng: number) => ((lng - minLng) / (maxLng - minLng || 1)) * (W - 80) + 40
  const y = (lat: number) => H - 40 - ((lat - minLat) / (maxLat - minLat || 1)) * (H - 80)
  const points = pings.map((p) => `${x(p.lng)},${y(p.lat)}`).join(' ')
  const last = pings[pings.length - 1]

  return (
    <div className="overflow-hidden rounded-lg border border-stone-200 bg-stone-950">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
        <defs>
          <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#1c1917" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#grid)" />
        <polyline points={points} fill="none" stroke="#f26522" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
        {pings.map((p, i) => (
          <circle key={i} cx={x(p.lng)} cy={y(p.lat)} r={i === pings.length - 1 ? 0 : 3} fill="#f4824c" opacity={0.35 + (i / pings.length) * 0.5} />
        ))}
        {/* current position */}
        <circle cx={x(last.lng)} cy={y(last.lat)} r="10" fill="#f26522" opacity="0.2">
          <animate attributeName="r" values="8;14;8" dur="2s" repeatCount="indefinite" />
        </circle>
        <circle cx={x(last.lng)} cy={y(last.lat)} r="5" fill="#f4824c" stroke="#fff" strokeWidth="1.5" />
        {/* labels */}
        <text x={x(pings[0].lng) + 10} y={y(pings[0].lat) + 4} fill="#a8a29e" fontSize="11" fontFamily="ui-sans-serif">
          {originLabel}
        </text>
        <text x={x(last.lng) + 12} y={y(last.lat) - 8} fill="#f4824c" fontSize="11" fontWeight="600" fontFamily="ui-sans-serif">
          {destLabel}
        </text>
        <text x="12" y={H - 12} fill="#57534e" fontSize="10" fontFamily="ui-monospace">
          GPS FEED · {pings.length} PINGS · IDEMPOTENT INGESTION
        </text>
      </svg>
    </div>
  )
}

// ── Device simulator controls (admin demo tool) ──────────────

function DeviceSimulatorControls({
  shipmentId,
  shipmentNumber,
  status,
  origin,
  dest,
}: {
  shipmentId: string
  shipmentNumber: string
  status: string
  origin: { city: string; state: string }
  dest: { city: string; state: string }
}) {
  const qc = useQueryClient()
  const [simRunning, setSimRunning] = useState(false)

  const simulatePing = useMutation({
    mutationFn: () => api(`/admin/shipments/${shipmentId}/simulate-ping`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Device ping ingested — position updated')
      qc.invalidateQueries({ queryKey: ['shipment', shipmentId] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Ping simulation failed'),
  })

  const startSim = useMutation({
    mutationFn: () =>
      api('/simulate', {
        method: 'POST',
        body: JSON.stringify({
          shipmentNumber,
          originCity: origin.city,
          originState: origin.state,
          destCity: dest.city,
          destState: dest.state,
          intervalSec: 8,
          maxSteps: 12,
        }),
        port: 3031,
      }),
    onSuccess: () => {
      setSimRunning(true)
      toast.success('Live device simulation started — pings every 8s')
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Could not reach the device gateway'),
  })

  const stopSim = useMutation({
    mutationFn: () => api('/stop', { method: 'POST', body: JSON.stringify({ shipmentNumber }), port: 3031 }),
    onSuccess: () => {
      setSimRunning(false)
      toast.success('Simulation stopped')
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Could not reach the device gateway'),
  })

  const routeEligible = status !== 'BOOKED' && status !== 'CANCELLED' && status !== 'POD_RECEIVED'

  if (!routeEligible) return null

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2.5">
      <span className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
        <RadioTower className="h-3.5 w-3.5 text-brand-600" /> Device gateway (dev)
      </span>
      <div className="ml-auto flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="h-8" disabled={simulatePing.isPending} onClick={() => simulatePing.mutate()}>
          {simulatePing.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Navigation className="mr-1.5 h-3.5 w-3.5" />}
          Simulate ping
        </Button>
        {simRunning ? (
          <Button size="sm" variant="outline" className="h-8 text-red-600 hover:bg-red-50" disabled={stopSim.isPending} onClick={() => stopSim.mutate()}>
            <Square className="mr-1.5 h-3 w-3" /> Stop simulation
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="h-8" disabled={startSim.isPending} onClick={() => startSim.mutate()}>
            {startSim.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Navigation className="mr-1.5 h-3.5 w-3.5" />}
            Start live simulation
          </Button>
        )}
      </div>
    </div>
  )
}
