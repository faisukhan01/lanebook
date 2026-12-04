'use client'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, PageHeader, RouteLine, StatusBadge, StatCard, fmtDateTime, fmtMoney } from '@/components/lanebook/shared'
import { api } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Boxes, Loader2, MapPinned, Truck } from 'lucide-react'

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

export function CarrierLoads() {
  const navigate = useAppStore((s) => s.navigate)
  const { data: shipments, isLoading } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<ShipmentRow[]>('/shipments'),
  })

  const active = (shipments ?? []).filter((s) => !['DELIVERED', 'POD_RECEIVED', 'CANCELLED'].includes(s.status))
  const tracking = (shipments ?? []).filter((s) => s.lastPingAt)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My Loads" description="Tenders assigned to your carrier — accept, track, and deliver." />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active loads" value={active.length} icon={Truck} hint="Booked → in transit" />
        <StatCard label="Reporting GPS" value={tracking.length} icon={MapPinned} hint="Device pings flowing" />
        <StatCard label="Total assigned" value={(shipments ?? []).length} icon={Boxes} hint="All time" />
      </div>

      <Card className="border-stone-200 shadow-none">
        <CardContent className="p-0">
          {(shipments ?? []).length === 0 ? (
            <div className="p-4">
              <EmptyState title="No loads assigned yet" description="Once ops tenders freight to your carrier, it appears here." icon={Truck} />
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {shipments!.map((s) => (
                <button
                  key={s.id}
                  onClick={() => navigate('shipment-detail', s.id)}
                  className="flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-stone-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-stone-900">{s.number}</span>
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
                      <p className="text-[11px] text-stone-400">load revenue</p>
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
