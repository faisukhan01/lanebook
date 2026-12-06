'use client'

import { AdminCarriers } from '@/components/lanebook/admin-carriers'
import { AdminExtractions, AdminOverview, AdminQuoteQueue, AdminShipments } from '@/components/lanebook/admin-portal'
import { AdminWebhooks } from '@/components/lanebook/admin-webhooks'
import { AppShell } from '@/components/lanebook/app-shell'
import { CarrierApplyView } from '@/components/lanebook/carrier-apply'
import { CarrierDocuments, CarrierLoads, CarrierRateInbox } from '@/components/lanebook/carrier-portal'
import { AdminSettlements, CarrierSettlements } from '@/components/lanebook/settlements'
import {
  CustomerDashboard,
  CustomerNewQuote,
  CustomerQuotes,
  CustomerShipments,
  ShipmentDetailView,
} from '@/components/lanebook/customer-portal'
import { LandingPage } from '@/components/lanebook/landing'
import { LoginView } from '@/components/lanebook/login-view'
import { api, type SessionUser } from '@/lib/api-client'
import { HOME_PAGE, useAppStore } from '@/lib/store/app-store'
import { Toaster } from '@/components/ui/sonner'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
  },
})

function PortalContent() {
  const user = useAppStore((s) => s.user)!
  const page = useAppStore((s) => s.page)
  const activeId = useAppStore((s) => s.activeId)

  if (page === 'shipment-detail' && activeId) {
    return <ShipmentDetailView key={activeId} id={activeId} />
  }

  switch (user.role) {
    case 'ADMIN':
      switch (page) {
        case 'overview':
          return <AdminOverview />
        case 'quote-queue':
          return <AdminQuoteQueue />
        case 'shipments':
          return <AdminShipments />
        case 'carriers':
          return <AdminCarriers />
        case 'settlements':
          return <AdminSettlements />
        case 'extractions':
          return <AdminExtractions />
        case 'webhooks':
          return <AdminWebhooks />
        default:
          return <AdminOverview />
      }
    case 'CUSTOMER':
      switch (page) {
        case 'dashboard':
          return <CustomerDashboard />
        case 'new-quote':
          return <CustomerNewQuote />
        case 'quotes':
          return <CustomerQuotes />
        case 'shipments':
          return <CustomerShipments />
        default:
          return <CustomerDashboard />
      }
    case 'CARRIER':
      switch (page) {
        case 'rate-inbox':
          return <CarrierRateInbox />
        case 'settlements':
          return <CarrierSettlements />
        case 'carrier-docs':
          return <CarrierDocuments />
        default:
          return <CarrierLoads />
      }
    default:
      return null
  }
}

function SessionGate() {
  const user = useAppStore((s) => s.user)
  const page = useAppStore((s) => s.page)
  const authChecked = useAppStore((s) => s.authChecked)
  const setUser = useAppStore((s) => s.setUser)
  const setAuthChecked = useAppStore((s) => s.setAuthChecked)
  const navigate = useAppStore((s) => s.navigate)

  useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      try {
        const data = await api<{ user: SessionUser | null }>('/auth/me')
        setUser(data.user)
        // session restored while sitting on a public page → jump into the role's portal home
        if (data.user) {
          const current = useAppStore.getState().page
          if (current === 'landing' || current === 'login') navigate(HOME_PAGE[data.user.role])
        }
      } catch {
        setUser(null)
      } finally {
        setAuthChecked()
      }
      return true
    },
    refetchOnMount: false,
    staleTime: Infinity,
  })

  // reset scroll when switching between public views (landing / login / apply)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page, user?.id])

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-100">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
          <p className="text-sm text-stone-500">Loading Lanebook…</p>
        </div>
      </div>
    )
  }

  if (!user) {
    if (page === 'landing') return <LandingPage />
    return page === 'apply-carrier' ? <CarrierApplyView /> : <LoginView />
  }

  return (
    <AppShell>
      <PortalContent />
    </AppShell>
  )
}

export default function Page() {
  const client = useMemo(() => queryClient, [])
  return (
    <QueryClientProvider client={client}>
      <SessionGate />
      <Toaster position="bottom-right" richColors />
    </QueryClientProvider>
  )
}
