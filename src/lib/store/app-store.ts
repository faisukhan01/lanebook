import { create } from 'zustand'
import type { SessionUser } from '@/lib/api-client'

export type PortalPage =
  | 'landing'
  | 'login'
  | 'dashboard'
  | 'new-quote'
  | 'quotes'
  | 'shipments'
  | 'shipment-detail'
  | 'overview'
  | 'quote-queue'
  | 'carriers'
  | 'settlements'
  | 'webhooks'
  | 'extractions'
  | 'loads'
  | 'rate-inbox'
  | 'carrier-docs'
  | 'apply-carrier'

export interface AppState {
  user: SessionUser | null
  page: PortalPage
  activeId: string | null
  authChecked: boolean
  setUser: (user: SessionUser | null) => void
  setAuthChecked: () => void
  navigate: (page: PortalPage, id?: string) => void
  reset: () => void
}

/** first page of each portal — where users land after login / session restore */
export const HOME_PAGE: Record<SessionUser['role'], PortalPage> = {
  ADMIN: 'overview',
  CUSTOMER: 'dashboard',
  CARRIER: 'loads',
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  page: 'landing',
  activeId: null,
  authChecked: false,
  setUser: (user) => set({ user }),
  setAuthChecked: () => set({ authChecked: true }),
  navigate: (page, id) => set({ page, activeId: id ?? null }),
  reset: () => set({ user: null, page: 'landing', activeId: null }),
}))
