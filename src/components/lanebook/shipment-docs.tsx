'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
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
import { Textarea } from '@/components/ui/textarea'
import { StatusBadge, fmtDateTime } from '@/components/lanebook/shared'
import { api, ApiClientError } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, CheckCircle2, Download, FileText, Loader2, PenLine, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

interface ExtractedFields {
  id: string
  status: string
  confidence: number | null
  fields: Record<string, string | number | boolean | null> | null
  summary: string | null
  error: string | null
  reviewedAt: string | null
}

interface ShipmentDocRow {
  id: string
  type: string
  fileName: string
  fileKey: string
  status: string
  createdAt: string
  extraction: ExtractedFields | null
}

const DOC_TYPE_LABELS: Record<string, string> = {
  BOL: 'Bill of Lading',
  INVOICE: 'Invoice',
  RATE_CONFIRMATION: 'Rate Confirmation',
  POD: 'Proof of Delivery',
  OTHER: 'Other',
}

const EXTRACTION_LABELS: Record<string, string> = {
  PENDING: 'Queued',
  RUNNING: 'AI reading…',
  COMPLETED: 'AI processed',
  NEEDS_REVIEW: 'Needs review',
  FAILED: 'AI failed',
}

function fieldLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
}

function fieldValue(v: string | number | boolean | null): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return String(v)
}

export function ShipmentDocumentsCard({
  shipmentId,
  shipmentStatus,
}: {
  shipmentId: string
  shipmentStatus: string
}) {
  const qc = useQueryClient()
  const userRole = useAppStore((s) => s.user?.role)
  const canUpload = userRole === 'ADMIN' || userRole === 'CARRIER'
  const isCancelled = shipmentStatus === 'CANCELLED'

  const { data: docs, isLoading } = useQuery({
    queryKey: ['shipment-docs', shipmentId],
    queryFn: () => api<ShipmentDocRow[]>(`/shipments/${shipmentId}/documents`),
    refetchInterval: (query) => {
      const rows = query.state.data
      const busy = rows?.some(
        (d) => !d.extraction || d.extraction.status === 'PENDING' || d.extraction.status === 'RUNNING',
      )
      return busy ? 5_000 : false
    },
  })

  // ── upload dialog ──
  const uploadOpenRef = useRef<HTMLButtonElement>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadType, setUploadType] = useState('BOL')
  const [pickedFile, setPickedFile] = useState<File | null>(null)

  const upload = useMutation({
    mutationFn: () => {
      const form = new FormData()
      form.append('type', uploadType)
      form.append('file', pickedFile!)
      return api<{ podFiled: boolean; settlementAccrued?: string | null }>(`/shipments/${shipmentId}/documents`, { method: 'POST', body: form })
    },
    onSuccess: (data) => {
      toast.success(
        data.podFiled
          ? data.settlementAccrued
            ? `POD filed — shipment is now POD Received · payout ${data.settlementAccrued} accrued`
            : 'POD filed — shipment is now POD Received'
          : 'Document uploaded — AI extraction started',
      )
      setUploadOpen(false)
      setPickedFile(null)
      qc.invalidateQueries({ queryKey: ['shipment-docs', shipmentId] })
      qc.invalidateQueries({ queryKey: ['shipment', shipmentId] })
      qc.invalidateQueries({ queryKey: ['settlements'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Upload failed'),
  })

  const podReady =
    canUpload && !isCancelled && (shipmentStatus === 'AT_DELIVERY' || shipmentStatus === 'DELIVERED')

  // ── review dialog ──
  const [reviewDoc, setReviewDoc] = useState<ShipmentDocRow | null>(null)
  const [reviewFields, setReviewFields] = useState<{ key: string; value: string }[]>([])
  const [rejectReason, setRejectReason] = useState('')
  const [reviewMode, setReviewMode] = useState<'approve' | 'correct' | 'reject'>('approve')

  const openReview = (doc: ShipmentDocRow) => {
    setReviewDoc(doc)
    setReviewMode('approve')
    setRejectReason('')
    setReviewFields(
      Object.entries(doc.extraction?.fields ?? {}).map(([key, value]) => ({
        key,
        value: value === null || value === undefined ? '' : String(value),
      })),
    )
  }

  const review = useMutation({
    mutationFn: (input: { action: 'approve' | 'correct' | 'reject'; fields?: Record<string, string>; reason?: string }) =>
      api(`/admin/extractions/${reviewDoc!.id}/review`, { method: 'POST', json: input }),
    onSuccess: (_data, input) => {
      toast.success(
        input.action === 'approve'
          ? 'Extraction approved'
          : input.action === 'correct'
            ? 'Corrections saved — document marked processed'
            : 'Extraction rejected and archived',
      )
      setReviewDoc(null)
      qc.invalidateQueries({ queryKey: ['shipment-docs', shipmentId] })
      qc.invalidateQueries({ queryKey: ['admin-extractions'] })
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Review failed'),
  })

  const needsReviewCount = docs?.filter((d) => d.extraction?.status === 'NEEDS_REVIEW').length ?? 0

  return (
    <Card className="lb-panel border-stone-200/80 bg-white/85 shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-brand-600" /> Documents &amp; AI extraction
            {needsReviewCount > 0 && (
              <Badge variant="outline" className="border-brand-300 bg-brand-100 text-brand-800">
                {needsReviewCount} to review
              </Badge>
            )}
          </span>
          {canUpload && !isCancelled && (
            <span className="flex gap-2">
              {podReady && (
                <Button
                  size="sm"
                  className="h-8 bg-brand-600 text-white hover:bg-brand-700"
                  onClick={() => {
                    setUploadType('POD')
                    setUploadOpen(true)
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> File POD
                </Button>
              )}
              <Button
                ref={uploadOpenRef}
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => {
                  setUploadType('BOL')
                  setUploadOpen(true)
                }}
              >
                <Upload className="h-3.5 w-3.5" /> Upload
              </Button>
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-4 w-4 animate-spin text-stone-400" />
          </div>
        ) : !docs || docs.length === 0 ? (
          <p className="py-4 text-sm text-stone-500">
            No documents yet. Upload bills of lading, invoices or the signed proof of delivery —
            the AI desk reads out the key fields automatically.
          </p>
        ) : (
          <div className="space-y-3">
            {docs.map((doc) => {
              const ex = doc.extraction
              const fields = Object.entries(ex?.fields ?? {}).filter(
                ([, v]) => v !== null && v !== undefined && v !== '',
              )
              return (
                <div key={doc.id} className="rounded-xl border border-stone-200 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-stone-400" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-stone-800">
                      {doc.fileName}
                    </span>
                    <Badge variant="outline" className="border-stone-300 bg-stone-50 text-stone-600">
                      {DOC_TYPE_LABELS[doc.type] ?? doc.type}
                    </Badge>
                    <StatusBadge status={doc.status} kind="document" />
                    <a
                      href={`/api/v1/files/${doc.fileKey}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-brand-600"
                    >
                      <Download className="h-3.5 w-3.5" /> View
                    </a>
                  </div>

                  {ex && (
                    <div className="mt-2.5 rounded-lg bg-stone-50 px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Bot className="h-3.5 w-3.5 text-brand-600" />
                        <span className="font-medium text-stone-700">{EXTRACTION_LABELS[ex.status] ?? ex.status}</span>
                        {ex.confidence !== null && ex.confidence !== undefined && (
                          <Badge
                            variant="outline"
                            className={
                              ex.confidence >= 0.75
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-brand-300 bg-brand-50 text-brand-700'
                            }
                          >
                            {Math.round(ex.confidence * 100)}% confidence
                          </Badge>
                        )}
                        {ex.status === 'NEEDS_REVIEW' && userRole === 'ADMIN' && (
                          <Button size="sm" className="ml-auto h-7 bg-brand-600 px-2.5 text-xs text-white hover:bg-brand-700" onClick={() => openReview(doc)}>
                            <PenLine className="h-3 w-3" /> Review
                          </Button>
                        )}
                      </div>
                      {ex.summary && <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{ex.summary}</p>}
                      {ex.error && <p className="mt-1.5 text-xs text-red-600">{ex.error}</p>}
                      {fields.length > 0 && (
                        <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                          {fields.map(([k, v]) => (
                            <div key={k} className="flex gap-1.5 text-xs">
                              <dt className="shrink-0 text-stone-500">{fieldLabel(k)}:</dt>
                              <dd className="min-w-0 truncate font-medium text-stone-800">{fieldValue(v)}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {ex.reviewedAt && (
                        <p className="mt-1.5 text-[11px] text-stone-400">Reviewed {fmtDateTime(ex.reviewedAt)}</p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>

      {/* Upload dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Upload shipment document</DialogTitle>
            <DialogDescription>
              PDF, PNG, JPEG or WEBP up to 10 MB. The AI desk extracts the key fields automatically —
              low-confidence reads land in the review queue.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="doc-type">Document type</Label>
              <Select value={uploadType} onValueChange={setUploadType}>
                <SelectTrigger id="doc-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-file">File</Label>
              <Input
                id="doc-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setPickedFile(e.target.files?.[0] ?? null)}
              />
            </div>
            {uploadType === 'POD' && podReady && (
              <p className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs text-brand-800">
                Filing a POD on a shipment that is At Delivery marks it POD Received and notifies the customer.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-brand-600 text-white hover:bg-brand-700"
              disabled={!pickedFile || upload.isPending}
              onClick={() => upload.mutate()}
            >
              {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Upload & extract'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review dialog */}
      <Dialog open={reviewDoc !== null} onOpenChange={(open) => !open && setReviewDoc(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Review AI extraction</DialogTitle>
            <DialogDescription>
              {reviewDoc?.fileName} — the model read {Math.round((reviewDoc?.extraction?.confidence ?? 0) * 100)}%
              confidence. Approve, correct the fields, or reject with a reason.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {reviewDoc?.extraction?.summary && (
              <p className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">{reviewDoc.extraction.summary}</p>
            )}
            {reviewMode === 'reject' ? (
              <div className="space-y-1.5">
                <Label htmlFor="reject-reason">Reason</Label>
                <Textarea
                  id="reject-reason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Why is this extraction wrong?"
                  rows={3}
                />
              </div>
            ) : (
              <>
                {reviewFields.map((row, i) => (
                  <div key={row.key} className="grid grid-cols-[150px_1fr] items-center gap-2">
                    <Label htmlFor={`rf-${i}`} className="truncate text-xs text-stone-500">
                      {fieldLabel(row.key)}
                    </Label>
                    <Input
                      id={`rf-${i}`}
                      className="h-8 text-sm"
                      value={row.value}
                      onChange={(e) =>
                        setReviewFields((rows) => rows.map((r, idx) => (idx === i ? { ...r, value: e.target.value } : r)))
                      }
                    />
                  </div>
                ))}
                {reviewFields.length === 0 && (
                  <p className="text-sm text-stone-500">The model returned no fields to correct.</p>
                )}
              </>
            )}
          </div>
          <DialogFooter className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (reviewMode !== 'reject') {
                  setReviewMode('reject')
                  return
                }
                review.mutate({ action: 'reject', reason: rejectReason })
              }}
              disabled={
                review.isPending ||
                (reviewMode === 'reject' && rejectReason.trim().length < 3)
              }
            >
              {reviewMode === 'reject' ? 'Confirm reject' : 'Reject'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setReviewMode('correct')
                const corrected = Object.fromEntries(
                  reviewFields.map((r) => [r.key, r.value === '' ? null : r.value]),
                )
                review.mutate({ action: 'correct', fields: corrected })
              }}
              disabled={review.isPending}
            >
              Save corrections
            </Button>
            <Button
              size="sm"
              className="bg-brand-600 text-white hover:bg-brand-700"
              onClick={() => review.mutate({ action: 'approve' })}
              disabled={review.isPending}
            >
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
