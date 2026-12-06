'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EmptyState, PageHeader, StatCard, fmtDateTime } from '@/components/lanebook/shared'
import { api, ApiClientError } from '@/lib/api-client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Activity,
  CheckCircle2,
  Copy,
  Globe,
  Inbox,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCcw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react'
import { useState } from 'react'

// ── Types ────────────────────────────────────────────────────

interface EndpointRow {
  id: string
  label: string
  url: string
  events: string[]
  active: boolean
  createdAt: string
  maskedSecret: string
  lastDelivery: { id: string; status: string; createdAt: string; eventType: string } | null
  deliveryCounts: { total: number; delivered: number; pending: number; dead: number }
}

interface DeliveryRow {
  id: string
  eventType: string
  shipmentId: string | null
  payload: Record<string, unknown>
  status: string
  attempts: number
  responseStatus: number | null
  lastError: string | null
  deliveredAt: string | null
  createdAt: string
}

const EVENT_OPTIONS = [
  { value: 'tracking.ping', label: 'Tracking pings', hint: 'Every GPS position report' },
  { value: 'shipment.status.changed', label: 'Status changes', hint: 'Lifecycle transitions incl. GPS-detected pickup/arrival' },
  { value: 'shipment.created', label: 'Shipment created', hint: 'New bookings' },
  { value: 'rate.accepted', label: 'Rate accepted', hint: 'Rate confirmations accepted by carriers' },
] as const

function deliveryStatusKind(status: string): 'delivered' | 'pending' | 'dead' {
  return status === 'DELIVERED' ? 'delivered' : status === 'DEAD' ? 'dead' : 'pending'
}

function DeliveryBadge({ status }: { status: string }) {
  const kind = deliveryStatusKind(status)
  return (
    <Badge
      variant="outline"
      className={
        kind === 'delivered'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : kind === 'dead'
            ? 'border-red-200 bg-red-50 text-red-700'
            : 'border-amber-200 bg-amber-50 text-amber-700'
      }
    >
      {kind === 'delivered' ? <CheckCircle2 className="mr-1 h-3 w-3" /> : kind === 'dead' ? <XCircle className="mr-1 h-3 w-3" /> : <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
      {status}
    </Badge>
  )
}

// ── Deliveries table for a selected endpoint ─────────────────

function EndpointDeliveries({ endpointId }: { endpointId: string }) {
  const qc = useQueryClient()
  const replay = useMutation({
    mutationFn: (deliveryId: string) => api(`/admin/webhooks/endpoints/${endpointId}/deliveries/${deliveryId}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Delivery re-queued — the engine will retry with backoff')
      qc.invalidateQueries({ queryKey: ['webhook-deliveries', endpointId] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Replay failed'),
  })

  const { data: deliveries, isLoading } = useQuery({
    queryKey: ['webhook-deliveries', endpointId],
    queryFn: () => api<DeliveryRow[]>(`/admin/webhooks/endpoints/${endpointId}/deliveries?take=30`),
    refetchInterval: 15_000,
  })

  const rows = deliveries ?? []
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-stone-400">No deliveries yet — trigger an event (e.g. a GPS ping) to see the fan-out here.</p>
  }

  return (
    <div className="max-h-96 space-y-2 overflow-y-auto pr-1 lanebook-scroll">
      {rows.map((d) => {
        const data = (d.payload?.data ?? {}) as Record<string, unknown>
        return (
          <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm">
            <DeliveryBadge status={d.status} />
            <span className="font-mono text-xs font-medium text-stone-700">{d.eventType}</span>
            {typeof data.shipmentNumber === 'string' && (
              <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] text-stone-600">{data.shipmentNumber}</span>
            )}
            <span className="text-xs text-stone-400">{fmtDateTime(d.createdAt)}</span>
            <span className="ml-auto flex items-center gap-2 text-xs text-stone-500">
              {d.responseStatus != null && <span className="font-mono">HTTP {d.responseStatus}</span>}
              <span>attempt {d.attempts}</span>
              {d.status === 'DEAD' && (
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={replay.isPending} onClick={() => replay.mutate(d.id)}>
                  <RotateCcw className="mr-1 h-3 w-3" /> Replay
                </Button>
              )}
            </span>
            {d.lastError && <p className="w-full truncate text-xs text-red-600" title={d.lastError}>{d.lastError}</p>}
          </div>
        )
      })}
    </div>
  )
}

// ── Main page ────────────────────────────────────────────────

export function AdminWebhooks() {
  const qc = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>(['tracking.ping'])
  const [createdSecret, setCreatedSecret] = useState<{ label: string; secret: string } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data: endpoints, isLoading } = useQuery({
    queryKey: ['webhook-endpoints'],
    queryFn: () => api<EndpointRow[]>('/admin/webhooks/endpoints'),
  })

  const create = useMutation({
    mutationFn: () =>
      api<{ id: string; secret: string }>('/admin/webhooks/endpoints', {
        method: 'POST',
        body: JSON.stringify({ label, url, events }),
      }),
    onSuccess: (data) => {
      setCreateOpen(false)
      setCreatedSecret({ label, secret: data.secret })
      setLabel('')
      setUrl('')
      setEvents(['tracking.ping'])
      qc.invalidateQueries({ queryKey: ['webhook-endpoints'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Create failed'),
  })

  const patch = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      api<{ secret?: string }>(`/admin/webhooks/endpoints/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: (res, vars) => {
      if (vars.data.rotateSecret && res.secret) {
        const ep = (endpoints ?? []).find((e) => e.id === vars.id)
        setCreatedSecret({ label: ep?.label ?? 'Endpoint', secret: res.secret })
      } else {
        toast.success('Endpoint updated')
      }
      qc.invalidateQueries({ queryKey: ['webhook-endpoints'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Update failed'),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api(`/admin/webhooks/endpoints/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Endpoint deleted')
      setSelectedId(null)
      qc.invalidateQueries({ queryKey: ['webhook-endpoints'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Delete failed'),
  })

  const rows = endpoints ?? []
  const selected = rows.find((e) => e.id === selectedId) ?? null
  const totals = rows.reduce(
    (acc, e) => ({
      delivered: acc.delivered + e.deliveryCounts.delivered,
      pending: acc.pending + e.deliveryCounts.pending,
      dead: acc.dead + e.deliveryCounts.dead,
    }),
    { delivered: 0, pending: 0, dead: 0 },
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Webhooks"
        description="Outbound event subscriptions — signed deliveries with retry, backoff and a dead-letter queue."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> New endpoint
          </Button>
        }
      />

      <div className="lb-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Endpoints" value={rows.length} icon={Globe} hint={`${rows.filter((e) => e.active).length} active`} />
        <StatCard label="Delivered" value={totals.delivered} icon={CheckCircle2} hint="Signed payloads accepted" />
        <StatCard label="In flight" value={totals.pending} icon={Activity} hint="Queued or retrying" />
        <StatCard label="Dead letters" value={totals.dead} icon={XCircle} hint="Replayable from here" />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-stone-400" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No webhook endpoints yet"
          description="Subscribe customer or partner systems to Lanebook events — every delivery is HMAC-signed and retried automatically."
          action={<Button onClick={() => setCreateOpen(true)}>Create your first endpoint</Button>}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((e) => (
            <Card key={e.id} className={`lb-panel border-stone-200/80 bg-white/85 shadow-none transition-colors ${selectedId === e.id ? 'ring-1 ring-amber-500' : ''}`}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="flex min-w-0 items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-amber-600" />
                    <span className="truncate">{e.label}</span>
                  </span>
                  <Badge variant="outline" className={e.active ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-stone-200 bg-stone-50 text-stone-500'}>
                    {e.active ? 'Active' : 'Paused'}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <p className="truncate font-mono text-xs text-stone-500" title={e.url}>{e.url}</p>
                <div className="flex flex-wrap gap-1.5">
                  {e.events.map((ev) => (
                    <span key={ev} className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] text-stone-600">{ev}</span>
                  ))}
                </div>
                <div className="flex items-center gap-4 text-xs text-stone-500">
                  <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {e.deliveryCounts.delivered} delivered</span>
                  <span className="flex items-center gap-1"><Activity className="h-3.5 w-3.5 text-amber-600" /> {e.deliveryCounts.pending} in flight</span>
                  <span className="flex items-center gap-1"><XCircle className="h-3.5 w-3.5 text-red-500" /> {e.deliveryCounts.dead} dead</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => setSelectedId(e.id === selectedId ? null : e.id)}>
                    <Inbox className="mr-1.5 h-3.5 w-3.5" /> Deliveries
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={patch.isPending}
                    onClick={() => patch.mutate({ id: e.id, data: { active: !e.active } })}
                  >
                    {e.active ? <Pause className="mr-1.5 h-3.5 w-3.5" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
                    {e.active ? 'Pause' : 'Resume'}
                  </Button>
                  <Button size="sm" variant="outline" disabled={patch.isPending} onClick={() => patch.mutate({ id: e.id, data: { rotateSecret: true } })}>
                    <RefreshCcw className="mr-1.5 h-3.5 w-3.5" /> Rotate secret
                  </Button>
                  <Button size="sm" variant="outline" className="text-red-600 hover:bg-red-50" disabled={remove.isPending} onClick={() => remove.mutate(e.id)}>
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                  </Button>
                  <span className="ml-auto self-center font-mono text-[11px] text-stone-400" title="Signing secret (masked)">{e.maskedSecret}</span>
                </div>

                {selectedId === e.id && (
                  <div className="border-t border-stone-100 pt-3">
                    <EndpointDeliveries endpointId={e.id} />
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New webhook endpoint</DialogTitle>
            <DialogDescription>Subscribers receive HMAC-signed deliveries — the secret is shown once after creation.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="wh-label">Label</Label>
              <Input id="wh-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Acme Corp — shipment feed" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-url">Endpoint URL</Label>
              <Input id="wh-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://customer.example.com/hooks/lanebook" />
            </div>
            <div className="space-y-2">
              <Label>Subscribed events</Label>
              {EVENT_OPTIONS.map((opt) => (
                <label key={opt.value} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-stone-200 p-2.5 transition-colors hover:bg-stone-50">
                  <Checkbox
                    className="mt-0.5"
                    checked={events.includes(opt.value)}
                    onCheckedChange={(v) => setEvents((prev) => (v ? [...prev, opt.value] : prev.filter((x) => x !== opt.value)))}
                  />
                  <span>
                    <span className="block text-sm font-medium text-stone-800">{opt.label}</span>
                    <span className="block text-xs text-stone-500">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={create.isPending || !label || !url || events.length === 0} onClick={() => create.mutate()}>
              {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Zap className="mr-2 h-4 w-4" />}
              Create endpoint
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Secret reveal (shown exactly once) */}
      <Dialog open={createdSecret !== null} onOpenChange={(open) => !open && setCreatedSecret(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-amber-600" /> Signing secret — copy it now
            </DialogTitle>
            <DialogDescription>
              This secret signs every delivery to “{createdSecret?.label}” with <code className="font-mono">X-Lanebook-Signature</code>.
              It will not be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
            <code className="min-w-0 flex-1 truncate font-mono text-sm text-stone-800">{createdSecret?.secret}</code>
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8 shrink-0"
              onClick={() => {
                if (createdSecret) void navigator.clipboard.writeText(createdSecret.secret)
                toast.success('Secret copied to clipboard')
              }}
              aria-label="Copy secret"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setCreatedSecret(null)}>I stored it safely</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
