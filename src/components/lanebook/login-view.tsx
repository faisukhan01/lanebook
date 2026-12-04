'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, ApiClientError, type SessionUser } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Boxes, FileText, Loader2, MapPinned, Route, ShieldCheck, Truck } from 'lucide-react'
import { useState } from 'react'

const DEMO_ACCOUNTS = [
  { label: 'Ops Console', email: 'admin@lanebook.io', password: 'Lanebook!2025' },
  { label: 'Customer', email: 'demo@meridianfoods.com', password: 'Customer!2025' },
  { label: 'Carrier', email: 'dispatch@ridgelinetransport.com', password: 'Carrier!2025' },
]

const FEATURES = [
  { icon: Route, title: 'Quote to POD', body: 'One auditable lifecycle — quote, booking, rate confirmation, tracking, proof of delivery.' },
  { icon: MapPinned, title: 'Live tracking feed', body: 'Authenticated, idempotent GPS webhook ingestion with a real-time position stream.' },
  { icon: FileText, title: 'AI document desk', body: 'BOLs, invoices and rate cons extracted into validated data — exceptions routed to humans.' },
]

export function LoginView() {
  const setUser = useAppStore((s) => s.setUser)
  const navigate = useAppStore((s) => s.navigate)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const login = useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api<{ user: SessionUser }>('/auth/login', { method: 'POST', json: input }),
    onSuccess: (data) => {
      setUser(data.user)
      toast.success(`Welcome back, ${data.user.name}`)
    },
    onError: (error) => {
      const message = error instanceof ApiClientError ? error.message : 'Login failed'
      toast.error(message)
    },
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) return toast.error('Enter your email and password')
    login.mutate({ email, password })
  }

  const quickFill = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(acc.email)
    setPassword(acc.password)
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-stone-950 p-10 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '26px 26px' }}
        />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500">
            <Boxes className="h-5 w-5 text-stone-950" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight text-white">Lanebook</p>
            <p className="text-xs text-stone-400">Freight Operations Platform</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="ml-auto rounded-full border border-stone-800 px-3.5 py-1.5 text-xs font-medium text-stone-400 transition-colors hover:border-amber-300/50 hover:text-amber-400"
          >
            ← Back to site
          </button>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-white">
            Freight operations,
            <span className="text-amber-400"> unified.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-stone-400">
            The shipment lifecycle — quote, booking, rate confirmation, tracking and proof of delivery — in one
            system of record, with every event written to an immutable audit stream.
          </p>
          <div className="mt-10 space-y-5">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-3.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-800 bg-stone-900">
                  <f.icon className="h-4 w-4 text-amber-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-stone-200">{f.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-stone-600">Next.js · Node.js · PostgreSQL · REST APIs &amp; Webhooks · In-house workflow engine</p>
      </div>

      {/* Login form */}
      <div className="flex items-center justify-center bg-white px-6 py-16 sm:px-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500">
              <Boxes className="h-4.5 w-4.5 text-stone-950" />
            </div>
            <p className="text-base font-semibold tracking-tight text-stone-900">Lanebook</p>
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Sign in to your portal</h2>
          <p className="mt-1 text-sm text-stone-500">Customer, carrier and operations consoles.</p>

          <button
            type="button"
            onClick={() => navigate('landing')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-stone-500 transition-colors hover:text-amber-600 lg:hidden"
          >
            ← Back to site
          </button>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" />
            </div>
            <Button type="submit" disabled={login.isPending} className="h-10 w-full bg-amber-600 text-white hover:bg-amber-700">
              {login.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => navigate('apply-carrier')}
            className="mt-5 flex w-full items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 text-left transition-colors hover:border-amber-300 hover:bg-amber-50"
          >
            <span className="flex items-center gap-2.5">
              <Truck className="h-4 w-4 text-amber-600" />
              <span>
                <span className="block text-sm font-medium text-stone-800">Haul with Lanebook</span>
                <span className="block text-xs text-stone-500">Apply as a carrier — 3 minute onboarding</span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </button>

          <div className="mt-8 rounded-xl border border-stone-200 bg-stone-50 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-600">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
              Demo accounts — click to fill
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => quickFill(acc)}
                  className="rounded-lg border border-stone-200 bg-white px-2 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-amber-300 hover:bg-amber-50"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
