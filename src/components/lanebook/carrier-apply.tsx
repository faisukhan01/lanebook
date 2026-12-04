'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, ApiClientError } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Boxes, CheckCircle2, FileUp, Loader2, ShieldCheck, Truck } from 'lucide-react'
import { useRef, useState } from 'react'

const DOC_FIELDS = [
  { key: 'MC_AUTHORITY', label: 'MC Authority', hint: 'FMCSA operating authority letter' },
  { key: 'INSURANCE_CERT', label: 'Insurance Certificate', hint: 'COI with cargo + auto liability' },
  { key: 'W9', label: 'W-9 (optional)', hint: 'For carrier settlements' },
] as const

/**
 * Public carrier onboarding — reachable from the sign-in screen.
 * Submits the company profile + authority documents; ops reviews before
 * any portal access is provisioned (no credentials until approval).
 */
export function CarrierApplyView() {
  const navigate = useAppStore((s) => s.navigate)

  const [legalName, setLegalName] = useState('')
  const [dbaName, setDbaName] = useState('')
  const [mcNumber, setMcNumber] = useState('')
  const [dotNumber, setDotNumber] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [fleetNotes, setFleetNotes] = useState('')
  const [files, setFiles] = useState<Record<string, File | null>>({})
  const [done, setDone] = useState<{ legalName: string } | null>(null)

  const inputsRef = useRef<Record<string, HTMLInputElement | null>>({})

  const apply = useMutation({
    mutationFn: async () => {
      // 1) company profile (public endpoint)
      const res = await api<{ id: string; legalName: string }>('/carriers/apply', {
        method: 'POST',
        json: {
          legalName,
          dbaName: dbaName || undefined,
          mcNumber,
          dotNumber: dotNumber || undefined,
          email,
          phone,
          address: { city, state },
          notes: fleetNotes || undefined,
        },
      })
      // 2) documents — best effort so one bad file doesn't void the application
      for (const [type, file] of Object.entries(files)) {
        if (!file) continue
        const form = new FormData()
        form.append('type', type)
        form.append('file', file)
        try {
          await api(`/carriers/apply/${res.id}/documents`, { method: 'POST', body: form })
        } catch (err) {
          toast.warning(`${file.name} was rejected: ${err instanceof ApiClientError ? err.message : 'upload failed'}`)
        }
      }
      return res
    },
    onSuccess: (res) => {
      setDone({ legalName: res.legalName })
      toast.success('Application submitted')
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Application failed'),
  })

  const pickFile = (key: string, file: File | null) => {
    if (file && file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds the 10 MB limit')
      return
    }
    setFiles((f) => ({ ...f, [key]: file }))
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!legalName || !mcNumber || !email || !phone || !city || !state) {
      return toast.error('Fill every required field')
    }
    apply.mutate()
  }

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-100 px-6 py-16">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100">
            <CheckCircle2 className="h-6 w-6 text-emerald-700" />
          </div>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-stone-900">Application received</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-500">
            {done.legalName} is now in the ops review queue. Our team verifies your authority and insurance documents —
            if approved, portal credentials are sent to <span className="font-medium text-stone-700">{email}</span>.
          </p>
          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-stone-400">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
            MC {mcNumber} · {city}, {state}
          </div>
          <Button variant="outline" className="mt-6 w-full h-10" onClick={() => navigate('dashboard')}>
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-stone-950 p-10 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '26px 26px' }}
        />
        <button onClick={() => navigate('dashboard')} className="relative flex w-fit items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500">
            <Boxes className="h-5 w-5 text-stone-950" />
          </div>
          <div className="text-left">
            <p className="text-lg font-semibold tracking-tight text-white">Lanebook</p>
            <p className="text-xs text-stone-400">Freight Operations Platform</p>
          </div>
        </button>

        <div className="relative max-w-md">
          <Truck className="h-8 w-8 text-amber-400" />
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-white">
            Haul for Lanebook<span className="text-amber-400"> customers.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-stone-400">
            Join the carrier network: receive tendered loads in your rate inbox, accept with one click, and get
            paid on verified paperwork. One approval, every lane.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-stone-300">
            {['Tendered loads with transparent rates', 'One-click rate confirmation acceptance', 'Document compliance tracked for you'].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> {t}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-stone-600">Applications are reviewed by operations before network access is granted.</p>
      </div>

      {/* Application form */}
      <div className="bg-white px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-lg">
          <button onClick={() => navigate('dashboard')} className="mb-6 inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </button>
          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Carrier application</h2>
          <p className="mt-1 text-sm text-stone-500">Company details, authority and insurance documents.</p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="legalName">Legal company name *</Label>
                <Input id="legalName" className="h-10" placeholder="Sunrise Logistics Inc." value={legalName} onChange={(e) => setLegalName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dbaName">DBA name</Label>
                <Input id="dbaName" className="h-10" placeholder="Sunrise" value={dbaName} onChange={(e) => setDbaName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mcNumber">MC number *</Label>
                <Input id="mcNumber" className="h-10" placeholder="1098233" inputMode="numeric" value={mcNumber} onChange={(e) => setMcNumber(e.target.value.replace(/[^0-9]/g, ''))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dotNumber">DOT number</Label>
                <Input id="dotNumber" className="h-10" placeholder="3729110" inputMode="numeric" value={dotNumber} onChange={(e) => setDotNumber(e.target.value.replace(/[^0-9]/g, ''))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Dispatch email *</Label>
                <Input id="email" type="email" className="h-10" placeholder="dispatch@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone *</Label>
                <Input id="phone" className="h-10" placeholder="+1 213 555 0186" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="city">City *</Label>
                <Input id="city" className="h-10" placeholder="Long Beach" value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="state">State *</Label>
                <Input id="state" className="h-10" placeholder="CA" maxLength={60} value={state} onChange={(e) => setState(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fleetNotes">Fleet profile (optional)</Label>
              <textarea
                id="fleetNotes"
                rows={2}
                placeholder="12 trucks, reefer focus, California + Southwest lanes…"
                value={fleetNotes}
                onChange={(e) => setFleetNotes(e.target.value)}
                className="flex min-h-[60px] w-full rounded-md border border-stone-200 bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-stone-400 focus-visible:border-amber-500 focus-visible:ring-[3px] focus-visible:ring-amber-500/20"
              />
            </div>

            <div className="space-y-2">
              <Label>Documents</Label>
              {DOC_FIELDS.map((d) => (
                <div key={d.key} className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-stone-800">{d.label}</p>
                    <p className="text-xs text-stone-400">{d.hint}</p>
                  </div>
                  <input
                    ref={(el) => { inputsRef.current[d.key] = el }}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => pickFile(d.key, e.target.files?.[0] ?? null)}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => inputsRef.current[d.key]?.click()}>
                    <FileUp className="h-3.5 w-3.5" />
                    {files[d.key] ? 'Replace' : 'Upload'}
                  </Button>
                </div>
              ))}
              {Object.entries(files).filter(([, f]) => f).length > 0 && (
                <p className="text-xs text-emerald-700">
                  {Object.entries(files).filter(([, f]) => f).map(([k, f]) => `${k}: ${f!.name}`).join(' · ')}
                </p>
              )}
            </div>

            <Button type="submit" disabled={apply.isPending} className="h-10 w-full bg-amber-600 text-white hover:bg-amber-700">
              {apply.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Submit application'}
            </Button>
            <p className="text-center text-xs text-stone-400">
              By submitting you confirm your authority and insurance documents are current.
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}
