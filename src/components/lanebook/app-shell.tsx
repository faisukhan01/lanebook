'use client'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { api, type SessionUser } from '@/lib/api-client'
import { useAppStore, type PortalPage } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, Bell, Boxes, FileText, LayoutDashboard, Loader2, LogOut, Mail, MapPinned, Menu, PlusCircle, Radio, ScanText, ScrollText, Truck } from 'lucide-react'
import { toast } from 'sonner'
import type { LucideIcon } from 'lucide-react'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { cn } from '@/lib/utils'
import { useState } from 'react'

interface NavItem {
  page: PortalPage
  label: string
  icon: LucideIcon
  badge?: string
}

const NAV: Record<SessionUser['role'], NavItem[]> = {
  ADMIN: [
    { page: 'overview', label: 'Overview', icon: LayoutDashboard },
    { page: 'quote-queue', label: 'Quote Queue', icon: ScrollText },
    { page: 'shipments', label: 'Shipments', icon: Truck },
    { page: 'carriers', label: 'Carriers', icon: Boxes },
    { page: 'settlements', label: 'Settlements', icon: Banknote },
    { page: 'extractions', label: 'AI Document Desk', icon: ScanText },
    { page: 'webhooks', label: 'Webhooks', icon: Radio },
  ],
  CUSTOMER: [
    { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { page: 'new-quote', label: 'New Quote', icon: PlusCircle },
    { page: 'quotes', label: 'My Quotes', icon: ScrollText },
    { page: 'shipments', label: 'Shipments', icon: Truck },
  ],
  CARRIER: [
    { page: 'loads', label: 'My Loads', icon: Truck },
    { page: 'rate-inbox', label: 'Rate Inbox', icon: Mail },
    { page: 'settlements', label: 'Settlements', icon: Banknote },
    { page: 'carrier-docs', label: 'Documents', icon: FileText },
  ],
}

const PAGE_TITLES: Record<PortalPage, string> = {
  dashboard: 'Dashboard',
  'new-quote': 'Request a Quote',
  quotes: 'My Quotes',
  shipments: 'Shipments',
  'shipment-detail': 'Shipment Detail',
  overview: 'Operations Overview',
  'quote-queue': 'Quote Queue',
  carriers: 'Carrier Network',
  settlements: 'Settlements',
  extractions: 'AI Document Desk',
  webhooks: 'Webhooks',
  loads: 'My Loads',
  'rate-inbox': 'Rate Inbox',
  'carrier-docs': 'Compliance Documents',
  'apply-carrier': 'Carrier Application',
}

interface NotificationRow {
  id: string
  title: string
  body: string
  level: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR'
  readAt: string | null
  createdAt: string
}

function NotificationsBell() {
  const qc = useQueryClient()
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<NotificationRow[]>('/notifications'),
    refetchInterval: 20_000,
  })

  const markAll = useMutation({
    mutationFn: () => api<{ markedAll: boolean }>('/notifications', { method: 'PATCH' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const notifications = data ?? []
  const unread = notifications.filter((n) => !n.readAt).length

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9 text-stone-600 hover:text-stone-900" aria-label="Notifications">
          <Bell className="h-4.5 w-4.5" />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-semibold text-white">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <p className="text-sm font-semibold text-stone-900">Notifications</p>
          {unread > 0 && (
            <button onClick={() => markAll.mutate()} className="text-xs font-medium text-amber-700 hover:text-amber-800" disabled={markAll.isPending}>
              Mark all read
            </button>
          )}
        </div>
        <Separator />
        <ScrollArea className="max-h-80">
          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-stone-400">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`border-b border-stone-100 px-4 py-3 ${!n.readAt ? 'bg-amber-50/50' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-snug text-stone-800">{n.title}</p>
                  {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" />}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{n.body}</p>
              </div>
            ))
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

// ── Shared nav bits ──────────────────────────────────────────

function BrandBlock({ roleLabel }: { roleLabel: string }) {
  return (
    <div className="flex flex-col items-center px-4 pb-5 pt-6 text-center">
      <LaneBookLogo fill tone="ink" wordFont="sans" animated className="px-1" />
      <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-200/80 bg-gradient-to-r from-amber-50 to-orange-50 px-3 py-1">
        <span className="lb-live text-amber-500" aria-hidden="true" />
        <span className="text-[11px] font-semibold tracking-wide text-amber-800">{roleLabel}</span>
      </div>
    </div>
  )
}

function NavList({ items, page, onNavigate }: { items: NavItem[]; page: PortalPage; onNavigate: (p: PortalPage) => void }) {
  return (
    <nav className="lb-nav-stagger flex-1 space-y-1.5 overflow-y-auto px-3 py-4" aria-label="Portal navigation">
      <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">Workspace</p>
      {items.map((item) => {
        const active = page === item.page || (item.page === 'shipments' && page === 'shipment-detail')
        return (
          <button
            key={item.page}
            onClick={() => onNavigate(item.page)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-all duration-200',
              active
                ? 'bg-gradient-to-r from-amber-500/15 via-amber-500/8 to-transparent text-stone-900 shadow-[inset_0_0_0_1px_rgb(245_158_11/0.22)]'
                : 'text-stone-600 hover:bg-stone-100/80 hover:text-stone-900',
            )}
          >
            {active && (
              <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-amber-400 to-amber-600 shadow-[0_0_8px_rgb(245_158_11/0.55)]" aria-hidden="true" />
            )}
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-300 group-hover:scale-105',
                active
                  ? 'bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md shadow-amber-500/30'
                  : 'bg-stone-100 text-stone-500 group-hover:bg-amber-100/80 group-hover:text-amber-700',
              )}
            >
              <item.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
            {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />}
            {item.badge && (
              <span className="ml-auto rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">{item.badge}</span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

function SidebarFooter() {
  return (
    <div className="px-3 pb-4">
      <div className="rounded-xl border border-stone-200/80 bg-gradient-to-br from-stone-50 to-amber-50/50 px-3.5 py-3">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
          <Truck className="h-3 w-3 text-amber-600" />
          Lanebook TMS · v0.1.0
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-stone-400">Auditable freight operations</p>
      </div>
    </div>
  )
}

// ── Shell ────────────────────────────────────────────────────

export function AppShell({ children }: { children: React.ReactNode }) {
  const user = useAppStore((s) => s.user)!
  const page = useAppStore((s) => s.page)
  const navigate = useAppStore((s) => s.navigate)
  const reset = useAppStore((s) => s.reset)

  const logout = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      reset()
      toast.success('Signed out')
    },
  })

  const items = NAV[user.role]
  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const roleLabel = user.role === 'ADMIN' ? 'Operations' : user.role === 'CUSTOMER' ? 'Customer Portal' : 'Carrier Portal'
  const [menuOpen, setMenuOpen] = useState(false)

  const go = (p: PortalPage) => {
    navigate(p)
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-stone-100 via-stone-50 to-amber-50/40">
      {/* Desktop sidebar — light, warm, branded */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-stone-200/80 bg-white/85 backdrop-blur md:flex">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-amber-100/50 via-orange-50/30 to-transparent" />
        <BrandBlock roleLabel={roleLabel} />
        <Separator className="bg-gradient-to-r from-transparent via-stone-200 to-transparent" />
        <NavList items={items} page={page} onNavigate={go} />
        <SidebarFooter />
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen flex-1 flex-col md:pl-64">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-stone-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            {/* Mobile menu */}
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 text-stone-700 md:hidden" aria-label="Open navigation menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" aria-describedby={undefined} className="w-72 border-r border-stone-200 bg-white p-0">
                <SheetHeader className="border-b border-stone-100 px-0 pb-4 pt-5">
                  <SheetTitle asChild>
                    <div>
                      <BrandBlock roleLabel={roleLabel} />
                    </div>
                  </SheetTitle>
                </SheetHeader>
                <NavList items={items} page={page} onNavigate={go} />
                <div className="border-t border-stone-100 px-4 py-4">
                  <div className="flex items-center gap-3 rounded-xl border border-stone-200/80 bg-stone-50 p-3">
                    <Avatar className="h-8 w-8 border border-amber-200">
                      <AvatarFallback className="bg-gradient-to-br from-amber-400 to-amber-600 text-[10px] font-bold text-white">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-stone-800">{user.name}</p>
                      <p className="text-[11px] text-stone-500">{user.email}</p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="mt-3 w-full justify-start border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => logout.mutate()}
                    disabled={logout.isPending}
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
            <div className="md:hidden">
              <LaneBookLogo height={24} tone="ink" wordFont="sans" animated word={false} />
            </div>
            <div className="hidden items-center gap-2.5 md:flex">
              <span className="h-5 w-1 rounded-full bg-gradient-to-b from-amber-400 to-amber-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold tracking-tight text-stone-800">{PAGE_TITLES[page]}</h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <NotificationsBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-stone-100" aria-label="Account menu">
                  <Avatar className="h-7 w-7 ring-2 ring-amber-200/70">
                    <AvatarFallback className="bg-gradient-to-br from-amber-400 to-amber-600 text-[10px] font-bold text-white">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left sm:block">
                    <p className="text-xs font-semibold leading-tight text-stone-800">{user.name}</p>
                    <p className="text-[11px] leading-tight text-stone-500">{roleLabel}</p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs font-normal text-stone-500">{user.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => logout.mutate()} className="text-red-600 focus:text-red-700">
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {logout.isPending ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
          </div>
        ) : (
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">{children}</main>
        )}
      </div>
    </div>
  )
}
