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
import { useAppStore } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Ban,
  Boxes,
  Check,
  Copy,
  Download,
  FileCheck2,
  FileUp,
  KeyRound,
  Loader2,
  ScrollText,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

// ── Types ────────────────────────────────────────────────────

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

interface CarrierListRow {
  id: string
  legalName: string
  dbaName: string | null
  mcNumber: string
  dotNumber: string | null
  email: string
  phone: string | null
  address: { city?: string; state?: string } | null
  status: string
  insuranceExpiry: string | null
  submittedAt: string
  reviewedAt: string | null
  notes: string | null
  hasLogin: boolean
  shipmentCount: number
  documents: Array<{ id: string; type: string; status: string; expiryDate: string | null }>
}

interface CarrierDetail extends Omit<CarrierListRow, 'documents'> {
  documents: CarrierDocRow[]
  users: Array<{ id: string; email: string; name: string }>
}

interface RateConRow {
  id: string
  number: string
  rate: string
  status: string
  createdAt: string
  carrier: string
  shipment: { id: string; number: string; customer: string; origin: { city: string; state: string }; destination: { city: string; state: string } }
}

const DOC_TYPE_LABELS: Record<string, string> = {
  MC_AUTHORITY: 'MC Authority',
  INSURANCE_CERT: 'Insurance Certificate',
  W9: 'W-9',
  SIGNED_RATE_CON: 'Signed Rate Con',
  OTHER: 'Other',
}

function insuranceHealth(expiry: string | null): { label: string; tone: string } {
  if (!expiry) return { label: 'No insurance on file', tone: 'border-stone-200 bg-stone-50 text-stone-500' }
  const days = Math.ceil((new Date(expiry).getTime() - Date.now()) / 86_400_000)
  if (days < 0) return { label: `Expired ${Math.abs(days)}d ago`, tone: 'border-red-200 bg-red-50 text-red-700' }
  if (days <= 30) return { label: `Expires in ${days}d`, tone: 'border-brand-200 bg-brand-50 text-brand-800' }
  return { label: `Valid to ${fmtDate(expiry)}`, tone: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
}

// ── Review dialog ────────────────────────────────────────────

function CarrierManageDialog({
  carrierId,
  onClose,
}: {
  carrierId: string
  onClose: () => void
}) {
  const qc = useQueryClient()
  const [insuranceExpiry, setInsuranceExpiry] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [credentials, setCredentials] = useState<{ email: string; tempPassword: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [uploadType, setUploadType] = useState('W9')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [pickedFile, setPickedFile] = useState<File | null>(null)

  const { data: carrier, isLoading } = useQuery({
    queryKey: ['carrier-detail', carrierId],
    queryFn: () => api<CarrierDetail>(`/carriers/${carrierId}`),
    enabled: !!carrierId,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['carrier-detail', carrierId] })
    qc.invalidateQueries({ queryKey: ['admin-carriers'] })
    qc.invalidateQueries({ queryKey: ['admin-overview'] })
  }

  const approve = useMutation({
    mutationFn: () =>
      api<{ login: { email: string; tempPassword: string } }>(`/admin/carriers/${carrierId}/approve`, {
        method: 'POST',
        json: { insuranceExpiry },
      }),
    onSuccess: (res) => {
      setCredentials(res.login)
      invalidate()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Approval failed'),
  })

  const reject = useMutation({
    mutationFn: () => api(`/admin/carriers/${carrierId}/reject`, { method: 'POST', json: { reason: rejectReason } }),
    onSuccess: () => {
      toast.success('Application rejected')
      invalidate()
      onClose()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Rejection failed'),
  })

  const uploadDoc = useMutation({
    mutationFn: () => {
      const form = new FormData()
      form.append('type', uploadType)
      form.append('file', pickedFile!)
      return api(`/admin/carriers/${carrierId}/documents`, { method: 'POST', body: form })
    },
    onSuccess: () => {
      toast.success('Document uploaded')
      setPickedFile(null)
      invalidate()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Upload failed'),
  })

  const reviewDoc = useMutation({
    mutationFn: (input: { docId: string; status: string }) =>
      api(`/admin/carriers/${carrierId}/documents/${input.docId}/review`, {
        method: 'POST',
        json: { status: input.status },
      }),
    onSuccess: () => {
      toast.success('Document reviewed')
      invalidate()
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Review failed'),
  })

  const copyCredentials = async () => {
    if (!credentials) return
    await navigator.clipboard.writeText(`Email: ${credentials.email}\nTemp password: ${credentials.tempPassword}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const docApprovedCount = (carrier?.documents ?? []).filter((d) => d.status === 'PROCESSED').length
  const hasRequiredDocs = ['MC_AUTHORITY', 'INSURANCE_CERT'].every((t) =>
    (carrier?.documents ?? []).some((d) => d.type === t && d.status !== 'FAILED'),
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{carrier?.legalName ?? 'Review carrier'}</DialogTitle>
          <DialogDescription>
            {carrier && `MC ${carrier.mcNumber}${carrier.dotNumber ? ` · DOT ${carrier.dotNumber}` : ''} · ${carrier.email}`}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !carrier ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
          </div>
        ) : credentials ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
              <KeyRound className="h-4 w-4" /> Carrier approved — login provisioned
            </div>
            <div className="mt-3 space-y-1.5 rounded-lg bg-white p-3 font-mono text-sm text-stone-800">
              <p>email: {credentials.email}</p>
              <p>temp password: {credentials.tempPassword}</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-emerald-700">
              Shown once — copy and hand over through a secure channel. The carrier sets a new password on first sign-in
              (temporary password remains valid until changed).
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={copyCredentials} className="gap-1.5">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy credentials'}
              </Button>
              <Button size="sm" className="bg-stone-900 text-white hover:bg-stone-800" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={carrier.status} kind="carrier" />
              {carrier.hasLogin && (
                <Badge variant="outline" className="border-stone-200 text-stone-600">
                  portal login active
                </Badge>
              )}
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${insuranceHealth(carrier.insuranceExpiry).tone}`}>
                <ShieldCheck className="h-3 w-3" />
                {insuranceHealth(carrier.insuranceExpiry).label}
              </span>
            </div>

            {carrier.address && (carrier.address.city || carrier.address.state) && (
              <p className="text-sm text-stone-600">
                {carrier.address.city}, {carrier.address.state}
                {carrier.phone ? ` · ${carrier.phone}` : ''}
              </p>
            )}
            {carrier.notes && <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-600">{carrier.notes}</p>}

            <div>
              <p className="mb-2 text-sm font-semibold text-stone-800">
                Documents ({docApprovedCount}/{carrier.documents.length} verified)
              </p>
              {carrier.documents.length === 0 ? (
                <p className="rounded-lg border border-dashed border-stone-300 px-3 py-4 text-center text-sm text-stone-400">
                  No documents uploaded yet.
                </p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {carrier.documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-stone-800">{DOC_TYPE_LABELS[d.type] ?? d.type}</p>
                        <p className="truncate text-xs text-stone-400">
                          {d.fileName}
                          {d.expiryDate ? ` · doc expiry ${fmtDate(d.expiryDate)}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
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
                        {d.status !== 'PROCESSED' && (
                          <button
                            onClick={() => reviewDoc.mutate({ docId: d.id, status: 'PROCESSED' })}
                            className="rounded-md border border-emerald-200 p-1.5 text-emerald-700 hover:bg-emerald-50"
                            aria-label="Verify document"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {d.status === 'PROCESSED' && (
                          <button
                            onClick={() => reviewDoc.mutate({ docId: d.id, status: 'NEEDS_REVIEW' })}
                            className="rounded-md border border-brand-200 p-1.5 text-brand-700 hover:bg-brand-50"
                            aria-label="Flag document"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Ops upload on behalf */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  ref={(el) => { fileRef.current = el }}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => setPickedFile(e.target.files?.[0] ?? null)}
                />
                <Select value={uploadType} onValueChange={setUploadType}>
                  <SelectTrigger className="h-9 w-[190px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="gap-1.5">
                  <FileUp className="h-3.5 w-3.5" /> {pickedFile ? pickedFile.name.slice(0, 22) : 'Attach file'}
                </Button>
                <Button size="sm" onClick={() => uploadDoc.mutate()} disabled={!pickedFile || uploadDoc.isPending} className="gap-1.5 bg-stone-900 text-white hover:bg-stone-800">
                  {uploadDoc.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />} Upload
                </Button>
              </div>
            </div>

            {(carrier.status === 'PENDING' || carrier.status === 'UNDER_REVIEW') && (
              <div className="rounded-xl border border-stone-200 p-4">
                <p className="text-sm font-semibold text-stone-800">Decision</p>
                {!hasRequiredDocs && (
                  <p className="mt-2 flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs text-brand-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> MC authority + insurance certificate are required before approval.
                  </p>
                )}
                <div className="mt-3 grid gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="insuranceExpiry">Insurance expiry (approval sets compliance clock)</Label>
                    <Input
                      id="insuranceExpiry"
                      type="date"
                      className="h-10"
                      value={insuranceExpiry}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setInsuranceExpiry(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rejectReason">Rejection reason (if declining)</Label>
                    <Textarea id="rejectReason" rows={2} placeholder="Insurance certificate missing cargo coverage…" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
                  </div>
                </div>
                <DialogFooter className="mt-4">
                  <Button
                    variant="outline"
                    onClick={() => reject.mutate()}
                    disabled={reject.isPending || rejectReason.length < 3}
                    className="border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <X className="h-4 w-4" /> Reject
                  </Button>
                  <Button
                    onClick={() => approve.mutate()}
                    disabled={approve.isPending || !insuranceExpiry || !hasRequiredDocs}
                    className="bg-brand-600 text-white hover:bg-brand-700"
                  >
                    {approve.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    Approve &amp; provision login
                  </Button>
                </DialogFooter>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Page ─────────────────────────────────────────────────────

export function AdminCarriers() {
  const navigate = useAppStore((s) => s.navigate)
  const qc = useQueryClient()
  const [manageId, setManageId] = useState<string | null>(null)
  const [suspendFor, setSuspendFor] = useState<CarrierListRow | null>(null)

  const { data: carriers, isLoading } = useQuery({
    queryKey: ['admin-carriers'],
    queryFn: () => api<CarrierListRow[]>('/admin/carriers'),
  })

  const { data: rateCons } = useQuery({
    queryKey: ['rate-confirms'],
    queryFn: () => api<RateConRow[]>('/rate-confirmations'),
    refetchInterval: 30_000,
  })

  const suspend = useMutation({
    mutationFn: () => api(`/admin/carriers/${suspendFor!.id}/suspend`, { method: 'POST' }),
    onSuccess: () => {
      toast.success(`${suspendFor!.legalName} suspended`)
      setSuspendFor(null)
      qc.invalidateQueries({ queryKey: ['admin-carriers'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Suspension failed'),
  })

  const rows = carriers ?? []
  const approved = rows.filter((c) => c.status === 'APPROVED')
  const pending = rows.filter((c) => c.status === 'PENDING' || c.status === 'UNDER_REVIEW')
  const expiring = approved.filter((c) => {
    if (!c.insuranceExpiry) return false
    const days = Math.ceil((new Date(c.insuranceExpiry).getTime() - Date.now()) / 86_400_000)
    return days <= 30
  })

  const pendingRateCons = (rateCons ?? []).filter((r) => r.status === 'SENT')

  return (
    <div className="space-y-6">
      <PageHeader title="Carrier Network" description="Onboarding pipeline, document compliance and the tender book." />

      <div className="lb-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Approved carriers" value={approved.length} icon={Truck} hint="Active in network" />
        <StatCard label="Pending review" value={pending.length} icon={FileCheck2} hint="Applications in queue" />
        <StatCard label="Insurance expiring" value={expiring.length} icon={AlertTriangle} hint="Within 30 days" />
        <StatCard label="Open tenders" value={pendingRateCons.length} icon={ScrollText} hint="Rate cons awaiting response" />
      </div>

      {/* Applications */}
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Carriers ({rows.length})</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState title="No carriers yet" description="Applications from the public onboarding form land here." icon={Boxes} />
          ) : (
            <div className="divide-y divide-stone-100">
              {rows.map((c) => {
                const health = insuranceHealth(c.insuranceExpiry)
                return (
                  <div key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-stone-900">{c.legalName}</span>
                        <StatusBadge status={c.status} kind="carrier" />
                        <Badge variant="outline" className="font-mono text-[11px] text-stone-500">MC {c.mcNumber}</Badge>
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${health.tone}`}>
                          <ShieldCheck className="h-3 w-3" /> {health.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-500">
                        {c.email}
                        {c.address?.city ? ` · ${c.address.city}, ${c.address.state}` : ''}
                        {` · applied ${fmtDateTime(c.submittedAt)}`}
                        {c.shipmentCount > 0 ? ` · ${c.shipmentCount} shipment${c.shipmentCount > 1 ? 's' : ''}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => setManageId(c.id)}>
                        {c.status === 'APPROVED' ? 'Manage' : 'Review'}
                      </Button>
                      {c.status === 'APPROVED' && (
                        <Button size="sm" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50" onClick={() => setSuspendFor(c)}>
                          Suspend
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

      {/* Tender book */}
      <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Tender book</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {(rateCons ?? []).length === 0 ? (
            <EmptyState title="No rate confirmations yet" description="Tender booked loads from the Shipments board — every offer lands here." icon={ScrollText} />
          ) : (
            <div className="divide-y divide-stone-100">
              {(rateCons ?? []).slice(0, 10).map((rc) => (
                <button key={rc.id} onClick={() => navigate('shipments')} className="flex w-full items-center justify-between gap-3 py-3 text-left">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm text-stone-700">{rc.number}</span>
                      <StatusBadge status={rc.status} kind="rateconf" />
                      <Badge variant="outline" className="border-stone-200 text-stone-600">{rc.carrier}</Badge>
                    </div>
                    <RouteLine className="mt-1" origin={`${rc.shipment.origin.city}, ${rc.shipment.origin.state}`} destination={`${rc.shipment.destination.city}, ${rc.shipment.destination.state}`} />
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-stone-900">{fmtMoney(rc.rate)}</p>
                    <p className="font-mono text-[11px] text-stone-400">{rc.shipment.number}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {manageId && <CarrierManageDialog carrierId={manageId} onClose={() => setManageId(null)} />}

      {/* Suspend confirm */}
      <Dialog open={!!suspendFor} onOpenChange={(open) => !open && setSuspendFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Suspend {suspendFor?.legalName}?</DialogTitle>
            <DialogDescription>All carrier logins are deactivated immediately and new tenders are blocked.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendFor(null)}>Cancel</Button>
            <Button onClick={() => suspend.mutate()} disabled={suspend.isPending} className="bg-red-600 text-white hover:bg-red-700">
              {suspend.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />} Suspend carrier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
