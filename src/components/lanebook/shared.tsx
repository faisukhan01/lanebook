'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { ArrowRight, Inbox, type LucideIcon } from 'lucide-react'

// ── Status badges ────────────────────────────────────────────

const DOC_STYLES: Record<string, string> = {
  PENDING: 'bg-stone-100 text-stone-600 border-stone-300',
  UPLOADED: 'bg-amber-100 text-amber-800 border-amber-200',
  PROCESSING: 'bg-violet-100 text-violet-800 border-violet-200',
  PROCESSED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  NEEDS_REVIEW: 'bg-amber-100 text-amber-800 border-amber-200',
  FAILED: 'bg-red-100 text-red-700 border-red-200',
  ARCHIVED: 'bg-stone-100 text-stone-600 border-stone-300',
}

const SHIPMENT_STYLES: Record<string, string> = {
  BOOKED: 'bg-amber-100 text-amber-800 border-amber-200',
  DISPATCHED: 'bg-teal-100 text-teal-800 border-teal-200',
  PICKED_UP: 'bg-teal-100 text-teal-800 border-teal-200',
  IN_TRANSIT: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  AT_DELIVERY: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  DELIVERED: 'bg-neutral-900 text-white border-neutral-900',
  POD_RECEIVED: 'bg-stone-100 text-stone-700 border-stone-300',
  CANCELLED: 'bg-red-100 text-red-700 border-red-200',
}

const QUOTE_STYLES: Record<string, string> = {
  SUBMITTED: 'bg-amber-100 text-amber-800 border-amber-200',
  QUOTED: 'bg-violet-100 text-violet-800 border-violet-200',
  ACCEPTED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  DECLINED: 'bg-red-100 text-red-700 border-red-200',
  EXPIRED: 'bg-stone-100 text-stone-600 border-stone-300',
  CANCELLED: 'bg-stone-100 text-stone-600 border-stone-300',
}

const CARRIER_STYLES: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  UNDER_REVIEW: 'bg-violet-100 text-violet-800 border-violet-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-red-100 text-red-700 border-red-200',
  SUSPENDED: 'bg-stone-100 text-stone-700 border-stone-300',
}

const RATECONF_STYLES: Record<string, string> = {
  DRAFT: 'bg-stone-100 text-stone-600 border-stone-300',
  SENT: 'bg-amber-100 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  DECLINED: 'bg-red-100 text-red-700 border-red-200',
}

const SETTLEMENT_STYLES: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  PAID: 'bg-emerald-100 text-emerald-800 border-emerald-200',
}

const LABELS: Record<string, string> = {
  BOOKED: 'Booked',
  DISPATCHED: 'Dispatched',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  AT_DELIVERY: 'At Delivery',
  DELIVERED: 'Delivered',
  POD_RECEIVED: 'POD Filed',
  CANCELLED: 'Cancelled',
  SUBMITTED: 'Submitted',
  QUOTED: 'Quoted',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  EXPIRED: 'Expired',
  PENDING: 'Pending',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
  DRAFT: 'Draft',
  SENT: 'Sent',
  UPLOADED: 'Uploaded',
  PROCESSED: 'Verified',
  NEEDS_REVIEW: 'Needs Review',
  FAILED: 'Failed',
  PAID: 'Paid',
}

export function StatusBadge({ status, kind = 'shipment' }: { status: string; kind?: 'shipment' | 'quote' | 'carrier' | 'rateconf' | 'document' | 'settlement' }) {
  const styles =
    kind === 'quote' ? QUOTE_STYLES
    : kind === 'carrier' ? CARRIER_STYLES
    : kind === 'rateconf' ? RATECONF_STYLES
    : kind === 'document' ? DOC_STYLES
    : kind === 'settlement' ? SETTLEMENT_STYLES
    : SHIPMENT_STYLES
  return (
    <Badge variant="outline" className={cn('font-medium', styles[status] ?? 'bg-stone-100 text-stone-700 border-stone-300')}>
      {LABELS[status] ?? status}
    </Badge>
  )
}

// ── Layout primitives ────────────────────────────────────────

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-stone-500">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatCard({ label, value, icon: Icon, hint }: { label: string; value: string | number; icon: LucideIcon; hint?: string }) {
  return (
    <Card className="border-stone-200 shadow-none">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-stone-500">{label}</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100">
            <Icon className="h-4 w-4 text-amber-700" />
          </div>
        </div>
        <div className="mt-2 text-2xl font-semibold tracking-tight text-stone-900">{value}</div>
        {hint && <div className="mt-1 text-xs text-stone-400">{hint}</div>}
      </CardContent>
    </Card>
  )
}

export function EmptyState({ title, description, action, icon: Icon = Inbox }: { title: string; description?: string; action?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50/60 px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm">
        <Icon className="h-5 w-5 text-stone-400" />
      </div>
      <p className="mt-3 text-sm font-medium text-stone-700">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-stone-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function RouteLine({ origin, destination, className }: { origin: string; destination: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm text-stone-700', className)}>
      <span className="font-medium">{origin}</span>
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-stone-400" />
      <span className="font-medium">{destination}</span>
    </span>
  )
}

export function fmtDate(d?: string | Date | null, pattern = 'MMM d, yyyy') {
  if (!d) return '—'
  return format(new Date(d), pattern)
}

export function fmtDateTime(d?: string | Date | null) {
  return fmtDate(d, 'MMM d, yyyy · HH:mm')
}

export function fmtMoney(v?: string | number | null) {
  if (v === null || v === undefined) return '—'
  return `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
}
