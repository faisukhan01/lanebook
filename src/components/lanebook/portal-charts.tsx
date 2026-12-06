'use client'

/*
 * Portal charts — lightweight analytics for the portal home pages.
 *
 * PortalTrendChart  — amber gradient area chart (revenue / volume over 8 weeks)
 * PortalDonutChart  — status donut with center total + legend
 * weeklySeries()    — buckets rows into 7-day windows anchored to the newest data point
 *                     (anchoring to data instead of Date.now() keeps charts correct
 *                      even when seeded/demo dates drift from the client clock)
 * statusDistribution() — top statuses with brand colors, remainder grouped as "Other"
 */

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { useId, useMemo } from 'react'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// ── Status palette (mirrors the portal badge colors) ─────────

export const STATUS_META: Record<string, { label: string; color: string }> = {
  BOOKED: { label: 'Booked', color: '#f26522' },
  DISPATCHED: { label: 'Dispatched', color: '#14b8a6' },
  PICKED_UP: { label: 'Picked Up', color: '#0d9488' },
  IN_TRANSIT: { label: 'In Transit', color: '#10b981' },
  AT_DELIVERY: { label: 'At Delivery', color: '#34d399' },
  DELIVERED: { label: 'Delivered', color: '#57534e' },
  POD_RECEIVED: { label: 'POD Filed', color: '#a8a29e' },
  CANCELLED: { label: 'Cancelled', color: '#ef4444' },
  SUBMITTED: { label: 'Submitted', color: '#f26522' },
  QUOTED: { label: 'Quoted', color: '#8b5cf6' },
  ACCEPTED: { label: 'Accepted', color: '#10b981' },
  DECLINED: { label: 'Declined', color: '#ef4444' },
  EXPIRED: { label: 'Expired', color: '#a8a29e' },
  DRAFT: { label: 'Draft', color: '#a8a29e' },
  SENT: { label: 'Sent', color: '#f26522' },
  PAID: { label: 'Paid', color: '#10b981' },
  PENDING: { label: 'Pending', color: '#f26522' },
}

export interface SeriesPoint {
  label: string
  value: number
}

export interface Slice {
  name: string
  value: number
  color: string
}

// ── Data builders ────────────────────────────────────────────

const WEEK_MS = 7 * 86400000

export function weeklySeries<T>(
  rows: T[],
  getDate: (row: T) => string | null | undefined,
  getValue: (row: T) => number,
  weeks = 8,
): SeriesPoint[] {
  const items = rows
    .map((row) => {
      const d = getDate(row)
      const t = d ? new Date(d).getTime() : NaN
      return Number.isFinite(t) ? { t, v: getValue(row) } : null
    })
    .filter((x): x is { t: number; v: number } => x !== null)

  const latest = items.length ? Math.max(...items.map((i) => i.t)) : Date.now()
  const start0 = latest - weeks * WEEK_MS
  const buckets = Array.from({ length: weeks }, (_, i) => ({
    at: start0 + (i + 1) * WEEK_MS,
    label: format(start0 + i * WEEK_MS, 'MMM d'),
    value: 0,
  }))

  for (const item of items) {
    let idx = Math.floor((item.t - start0) / WEEK_MS)
    if (idx < 0) idx = 0
    if (idx >= weeks) idx = weeks - 1
    buckets[idx].value += item.v
  }

  return buckets.map(({ label, value }) => ({ label, value }))
}

function titleCase(status: string) {
  const s = status.replaceAll('_', ' ').toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function statusDistribution<T>(rows: T[], getStatus: (row: T) => string, cap = 5): Slice[] {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const status = getStatus(row)
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const slices = entries.slice(0, cap).map(([status, value]) => ({
    name: STATUS_META[status]?.label ?? titleCase(status),
    value,
    color: STATUS_META[status]?.color ?? '#a8a29e',
  }))
  const rest = entries.slice(cap)
  if (rest.length > 0) {
    slices.push({ name: 'Other', value: rest.reduce((sum, [, v]) => sum + v, 0), color: '#d6d3d1' })
  }
  return slices
}

function compactNumber(v: number) {
  if (Math.abs(v) >= 1000) {
    const k = v / 1000
    return `${k % 1 === 0 ? k : k.toFixed(1)}k`
  }
  return String(v)
}

// ── Chart card wrapper ───────────────────────────────────────

export function ChartCard({
  title,
  hint,
  children,
  className,
}: {
  title: string
  hint?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={cn('lb-panel border-stone-200/80 bg-white/85 shadow-none', className)}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        {hint && <p className="text-xs font-normal text-stone-400">{hint}</p>}
      </CardHeader>
      <CardContent className="pt-2">{children}</CardContent>
    </Card>
  )
}

// ── Trend area chart ─────────────────────────────────────────

function TrendTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean
  payload?: Array<{ value?: number | string }>
  label?: string
  formatter?: (v: number) => string
}) {
  if (!active || !payload?.length) return null
  const raw = Number(payload[0].value ?? 0)
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-lg">
      <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-stone-900">{formatter ? formatter(raw) : raw.toLocaleString('en-US')}</p>
    </div>
  )
}

export function PortalTrendChart({
  data,
  formatter,
  ariaLabel,
}: {
  data: SeriesPoint[]
  formatter?: (v: number) => string
  ariaLabel: string
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <div className="h-56 w-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`lbTrend${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f26522" stopOpacity={0.35} />
              <stop offset="55%" stopColor="#f26522" stopOpacity={0.1} />
              <stop offset="100%" stopColor="#f26522" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e7e5e4" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#a8a29e' }}
            axisLine={false}
            tickLine={false}
            minTickGap={18}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#a8a29e' }}
            axisLine={false}
            tickLine={false}
            width={44}
            tickFormatter={(v: number) => compactNumber(v)}
          />
          <Tooltip
            content={<TrendTooltip formatter={formatter} />}
            cursor={{ stroke: '#f26522', strokeOpacity: 0.35, strokeWidth: 1.5 }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="#f26522"
            strokeWidth={2.4}
            fill={`url(#lbTrend${gradientId})`}
            dot={false}
            activeDot={{ r: 4.5, fill: '#f26522', stroke: '#ffffff', strokeWidth: 2 }}
            animationDuration={900}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

// ── Status donut chart ───────────────────────────────────────

function DonutTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number | string; payload?: Slice }>
}) {
  if (!active || !payload?.length) return null
  const slice = payload[0].payload
  if (!slice) return null
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-lg">
      <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
        <span className="h-2 w-2 rounded-full" style={{ background: slice.color }} />
        {slice.name}
      </p>
      <p className="mt-0.5 text-sm font-bold text-stone-900">{slice.value}</p>
    </div>
  )
}

export function PortalDonutChart({ data, ariaLabel }: { data: Slice[]; ariaLabel: string }) {
  const total = useMemo(() => data.reduce((sum, d) => sum + d.value, 0), [data])

  if (data.length === 0 || total === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-sm text-stone-400" role="img" aria-label={ariaLabel}>
        No data to chart yet.
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-5 py-1 sm:flex-row">
      <div className="relative h-44 w-44 shrink-0" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<DonutTooltip />} />
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={data.length > 1 ? 3 : 0}
              strokeWidth={0}
              cornerRadius={6}
              animationDuration={900}
            >
              {data.map((slice) => (
                <Cell key={slice.name} fill={slice.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-2xl font-bold tracking-tight text-stone-900">{total}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">total</p>
        </div>
      </div>
      <ul className="grid flex-1 content-center gap-2">
        {data.map((slice) => (
          <li key={slice.name} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: slice.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-stone-600">{slice.name}</span>
            <span className="font-semibold text-stone-900">{slice.value}</span>
            <span className="w-9 text-right text-xs tabular-nums text-stone-400">
              {Math.round((slice.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
