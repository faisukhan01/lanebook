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
import { ChartCard, PortalDonutChart, PortalTrendChart, statusDistribution, weeklySeries } from '@/components/lanebook/portal-charts'
import { api, ApiClientError } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Boxes, CheckCircle2, Download, FileUp, Loader2, MapPinned, ScrollText, Truck, XCircle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

// ── Types ────────────────────────────────────────────────────

interface AddressJson {
  city: string
  state: string
}

interface ShipmentRow {
  id: string
  number: string
  status: string
  origin: AddressJson
  destination: AddressJson
  commodity: string
  weightLbs: number | null
  pickupDate: string | null
  deliveryDate: string | null
  customerRate: string
  lastPingAt: string | null
  createdAt: string
  eventCount: number
}

interface RateConRow {
  id: string
  number: string
  rate: string
  status: string
  sentAt: string | null
  acceptedAt: string | null
  createdAt: string
  shipment: {
    id: string
    number: string
    customer: string
    origin: AddressJson
    destination: AddressJson
    commodity: string
    equipmentType: string
    weightLbs: number | null
    pickupDate: string | null
    deliveryDate: string | null
  }
}

interface CarrierDocRow {
  id: string
  type: string
  fileName: string
  fileKey: string
  status: string
  expiryDate: string | null
  reviewedAt: string | null
  notes: string | null
}

interface CarrierProfile {
  id: string
  legalName: string
  mcNumber: string
  dotNumber: string | null
  email: string
  phone: string | null
  status: string
  insuranceExpiry: string | null
  documents: CarrierDocRow[]
}

const DOC_TYPE_LABELS: Record<string, string> = {
  MC_AUTHORITY: 'MC Authority',
  INSURANCE_CERT: 'Insurance Certificate',
  W9: 'W-9',
  SIGNED_RATE_CON: 'Signed Rate Con',
  OTHER: 'Other',
}

// ── My Loads ─────────────────────────────────────────────────

export function CarrierLoads() {
  const navigate = useAppStore((s) => s.navigate)
  const { data: shipments, isLoading } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<ShipmentRow[]>('/shipments'),
  })

  const active = (shipments ?? []).filter((s) => !['DELIVERED', 'POD_RECEIVED', 'CANCELLED'].includes(s.status))
  const tracking = (shipments ?? []).filter((s) => s.lastPingAt)
  const loadSeries = useMemo(() => weeklySeries(shipments ?? [], (s) => s.createdAt, () => 1), [shipments])
  const loadDist = useMemo(() => statusDistribution(shipments ?? [], (s) => s.status), [shipments])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My Loads" description="Dispatched freight for your carrier — track, deliver, get paid." />

      <div className="lb-stagger grid gap-4 sm:grid-cols-3">
        <StatCard label="Active loads" value={active.length} icon={Truck} hint="Dispatched → in transit" />
        <StatCard label="Reporting GPS" value={tracking.length} icon={MapPinned} hint="Device pings flowing" />
        <StatCard label="Total assigned" value={(shipments ?? []).length} icon={Boxes} hint="All time" />
      </div>

      <div className="lb-stagger grid gap-5 lg:grid-cols-5">
        <ChartCard title="Load volume" hint="Loads assigned per week — last 8 weeks" className="lg:col-span-3">
          <PortalTrendChart data={loadSeries} ariaLabel="Load volume for the last 8 weeks" />
        </ChartCard>
        <ChartCard title="Load status" hint="Your freight by lifecycle stage" className="lg:col-span-2">
          <PortalDonutChart data={loadDist} ariaLabel="Loads by status" />
        </ChartCard>
      </div>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-0">
          {(shipments ?? []).length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No loads assigned yet"
                description="Accept an offer in your Rate Inbox — accepted tenders appear here with full tracking."
                icon={Truck}
              />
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
                      {s.lastPingAt && <Badge variant="outline" className="border-emerald-200 text-emerald-700">GPS live</Badge>}
                    </div>
                    <RouteLine className="mt-1.5" origin={`${s.origin.city}, ${s.origin.state}`} destination={`${s.destination.city}, ${s.destination.state}`} />
                    <p className="mt-1 text-xs text-stone-500">
                      {s.commodity}
                      {s.weightLbs ? ` · ${s.weightLbs.toLocaleString()} lbs` : ''} · pickup {fmtDateTime(s.pickupDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm font-semibold text-stone-900">{fmtMoney(s.customerRate)}</p>
                      <p className="text-[11px] text-stone-400">load rate</p>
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

// ── Rate Inbox ───────────────────────────────────────────────

export function CarrierRateInbox() {
  const qc = useQueryClient()
  const [declineFor, setDeclineFor] = useState<RateConRow | null>(null)
  const [reason, setReason] = useState('')

  const { data: rateCons, isLoading } = useQuery({
    queryKey: ['rate-confirms'],
    queryFn: () => api<RateConRow[]>('/rate-confirmations'),
    refetchInterval: 20_000,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['rate-confirms'] })
    qc.invalidateQueries({ queryKey: ['shipments'] })
    qc.invalidateQueries({ queryKey: ['notifications'] })
  }

  const accept = useMutation({
    mutationFn: (rc: RateConRow) => api(`/rate-confirmations/${rc.id}/accept`, { method: 'POST' }),
    onSuccess: (_res, rc) => {
      toast.success(`${rc.number} accepted — load ${rc.shipment.number} dispatched to you`)
      invalidate()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Accept failed'),
  })

  const decline = useMutation({
    mutationFn: () => api(`/rate-confirmations/${declineFor!.id}/decline`, { method: 'POST', json: { reason } }),
    onSuccess: () => {
      toast.success(`Offer declined — ops notified`)
      setDeclineFor(null)
      setReason('')
      invalidate()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Decline failed'),
  })

  const offers = useMemo(() => (rateCons ?? []).filter((r) => r.status === 'SENT'), [rateCons])
  const history = useMemo(() => (rateCons ?? []).filter((r) => r.status !== 'SENT'), [rateCons])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Rate Inbox" description="Load offers from ops — accept the ones that fit your lanes." />

      <div className="lb-stagger grid gap-4 sm:grid-cols-3">
        <StatCard label="Open offers" value={offers.length} icon={ScrollText} hint="Awaiting your response" />
        <StatCard label="Accepted" value={(rateCons ?? []).filter((r) => r.status === 'ACCEPTED').length} icon={CheckCircle2} hint="All time" />
        <StatCard label="Revenue accepted" value={fmtMoney((rateCons ?? []).filter((r) => r.status === 'ACCEPTED').reduce((sum, r) => sum + Number(r.rate), 0))} icon={Truck} hint="From accepted tenders" />
      </div>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Open offers ({offers.length})</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {offers.length === 0 ? (
            <EmptyState title="Inbox is clear" description="New tendered loads from ops will appear here with the offered rate." icon={ScrollText} />
          ) : (
            <div className="divide-y divide-stone-100">
              {offers.map((rc) => (
                <div key={rc.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold whitespace-nowrap text-stone-900">{rc.number}</span>
                      <StatusBadge status={rc.status} kind="rateconf" />
                      <Badge variant="outline" className="border-stone-200 text-stone-600">{rc.shipment.customer}</Badge>
                    </div>
                    <RouteLine className="mt-1.5" origin={`${rc.shipment.origin.city}, ${rc.shipment.origin.state}`} destination={`${rc.shipment.destination.city}, ${rc.shipment.destination.state}`} />
                    <p className="mt-1 text-xs text-stone-500">
                      {rc.shipment.commodity} · {rc.shipment.equipmentType.replaceAll('_', ' ').toLowerCase()}
                      {rc.shipment.weightLbs ? ` · ${rc.shipment.weightLbs.toLocaleString()} lbs` : ''}
                      {rc.shipment.pickupDate ? ` · pickup ${fmtDate(rc.shipment.pickupDate)}` : ''}
                      {` · offered ${fmtDateTime(rc.sentAt)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <p className="text-base font-semibold text-stone-900">{fmtMoney(rc.rate)}</p>
                      <p className="text-[11px] text-stone-400">all-in rate</p>
                    </div>
                    <Button size="sm" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50" onClick={() => setDeclineFor(rc)}>
                      <XCircle className="h-4 w-4" /> Decline
                    </Button>
                    <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => accept.mutate(rc)} disabled={accept.isPending}>
                      {accept.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      Accept
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {history.length > 0 && (
        <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">History</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="divide-y divide-stone-100">
              {history.slice(0, 10).map((rc) => (
                <div key={rc.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm text-stone-700">{rc.number}</span>
                      <StatusBadge status={rc.status} kind="rateconf" />
                      <RouteLine origin={`${rc.shipment.origin.city}, ${rc.shipment.origin.state}`} destination={`${rc.shipment.destination.city}, ${rc.shipment.destination.state}`} />
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-medium text-stone-700">{fmtMoney(rc.rate)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Decline dialog */}
      <Dialog open={!!declineFor} onOpenChange={(open) => !open && setDeclineFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Decline {declineFor?.number}</DialogTitle>
            <DialogDescription>Ops is notified instantly so the load can be re-tendered.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="declineReason">Reason (required)</Label>
            <Textarea id="declineReason" rows={2} placeholder="No reefer capacity on that lane this week…" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclineFor(null)}>Cancel</Button>
            <Button onClick={() => decline.mutate()} disabled={decline.isPending || reason.length < 3} className="bg-stone-900 text-white hover:bg-stone-800">
              {decline.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Send decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ── My Documents ─────────────────────────────────────────────

export function CarrierDocuments() {
  const qc = useQueryClient()
  const [uploadType, setUploadType] = useState('W9')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [pickedFile, setPickedFile] = useState<File | null>(null)

  const { data: profile, isLoading } = useQuery({
    queryKey: ['carrier-profile'],
    queryFn: () => {
      const carrierId = useAppStore.getState().user?.carrierId
      return api<CarrierProfile>(`/carriers/${carrierId}`)
    },
  })

  const upload = useMutation({
    mutationFn: () => {
      const carrierId = useAppStore.getState().user?.carrierId
      const form = new FormData()
      form.append('type', uploadType)
      form.append('file', pickedFile!)
      return api(`/carriers/apply/${carrierId}/documents`, { method: 'POST', body: form })
    },
    onSuccess: () => {
      toast.success('Document uploaded — pending ops review')
      setPickedFile(null)
      qc.invalidateQueries({ queryKey: ['carrier-profile'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Upload failed'),
  })

  if (isLoading || !profile) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  const health = profile.insuranceExpiry
    ? (() => {
        const days = Math.ceil((new Date(profile.insuranceExpiry!).getTime() - Date.now()) / 86_400_000)
        if (days < 0) return { label: `Insurance expired ${Math.abs(days)}d ago`, tone: 'border-red-200 bg-red-50 text-red-700' }
        if (days <= 30) return { label: `Insurance expires in ${days}d`, tone: 'border-brand-200 bg-brand-50 text-brand-800' }
        return { label: `Compliance current`, tone: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
      })()
    : { label: 'No insurance on file', tone: 'border-red-200 bg-red-50 text-red-700' }

  return (
    <div className="space-y-6">
      <PageHeader title="Compliance Documents" description="Authority, insurance and settlement paperwork — kept current in one place." />

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900">{profile.legalName}</p>
              <p className="mt-0.5 font-mono text-xs text-stone-500">
                MC {profile.mcNumber}
                {profile.dotNumber ? ` · DOT ${profile.dotNumber}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={profile.status} kind="carrier" />
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${health.tone}`}>{health.label}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Documents on file ({profile.documents.length})</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {profile.documents.length === 0 ? (
            <EmptyState title="Nothing on file" description="Upload your authority and insurance documents below." icon={ScrollText} />
          ) : (
            <div className="divide-y divide-stone-100">
              {profile.documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-stone-800">{DOC_TYPE_LABELS[d.type] ?? d.type}</p>
                    <p className="truncate text-xs text-stone-400">
                      {d.fileName}
                      {d.expiryDate ? ` · expires ${fmtDate(d.expiryDate)}` : ''}
                      {d.reviewedAt ? ` · reviewed ${fmtDate(d.reviewedAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={d.status} kind="document" />
                    <a
                      href={`/api/v1/files/${d.fileKey}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-50 hover:text-stone-800"
                      aria-label="Download document"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50/60 p-3">
            <input
              ref={(el) => { fileRef.current = el }}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => setPickedFile(e.target.files?.[0] ?? null)}
            />
            <div className="w-44">
              <Label className="sr-only" htmlFor="docType">Document type</Label>
              <Select value={uploadType} onValueChange={setUploadType}>
                <SelectTrigger id="docType" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="gap-1.5">
              <FileUp className="h-3.5 w-3.5" /> {pickedFile ? pickedFile.name.slice(0, 24) : 'Choose file'}
            </Button>
            <Button size="sm" onClick={() => upload.mutate()} disabled={!pickedFile || upload.isPending} className="gap-1.5 bg-brand-600 text-white hover:bg-brand-700">
              {upload.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />} Upload
            </Button>
            <p className="text-xs text-stone-400">PDF or image · max 10 MB · re-uploading replaces the file</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
