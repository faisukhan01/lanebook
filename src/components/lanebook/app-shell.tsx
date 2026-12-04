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
import { api, type SessionUser } from '@/lib/api-client'
import { useAppStore, type PortalPage } from '@/lib/store/app-store'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, Bell, FileText, LayoutDashboard, Loader2, LogOut, Mail, MapPinned, PlusCircle, Radio, ScanText, ScrollText, Truck } from 'lucide-react'
import { toast } from 'sonner'
import type { LucideIcon } from 'lucide-react'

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

  return (
    <div className="flex min-h-screen bg-stone-100">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col bg-stone-950 md:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500">
            <Boxes className="h-4.5 w-4.5 text-stone-950" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">Lanebook</p>
            <p className="text-[11px] text-stone-500">{roleLabel}</p>
          </div>
        </div>
        <Separator className="bg-stone-800" />
        <nav className="flex-1 space-y-1 px-3 py-4">
          {items.map((item) => {
            const active = page === item.page || (item.page === 'shipments' && page === 'shipment-detail')
            return (
              <button
                key={item.page}
                onClick={() => navigate(item.page)}
                className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active ? 'bg-stone-800 text-amber-400' : 'text-stone-400 hover:bg-stone-900 hover:text-stone-200'
                }`}
              >
                <item.icon className={`h-4 w-4 ${active ? 'text-amber-400' : 'text-stone-500 group-hover:text-stone-300'}`} />
                {item.label}
                {item.badge && (
                  <span className="ml-auto rounded-full border border-stone-700 px-1.5 py-0.5 text-[10px] font-medium text-stone-400">{item.badge}</span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="px-5 py-4">
          <p className="text-[11px] leading-relaxed text-stone-600">
            Lanebook TMS · v0.1.0
            <br />
            Auditable freight operations
          </p>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen flex-1 flex-col md:pl-60">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-stone-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500 md:hidden">
              <Boxes className="h-3.5 w-3.5 text-stone-950" />
            </div>
            <h2 className="text-sm font-semibold text-stone-800">{PAGE_TITLES[page]}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <NotificationsBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-stone-100" aria-label="Account menu">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-stone-900 text-[10px] font-semibold text-amber-400">{initials}</AvatarFallback>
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
