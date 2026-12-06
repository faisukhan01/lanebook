'use client'

/*
 * LaneBook carrier application — haul with Lanebook.
 *
 * Same premium editorial language as the sign-in sheet: warm paper,
 * hairline frame with registration marks, Barlow Condensed display type,
 * IBM Plex Mono labels and the #f26522 accent. Editorial copy on the
 * left; the application form lives in one clean white panel with
 * underline fields and dashed document rows.
 */

import { api, ApiClientError } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, CheckCircle2, FileUp, Loader2 } from 'lucide-react'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { useRef, useState } from 'react'

const DOC_FIELDS = [
  { key: 'MC_AUTHORITY', label: 'MC Authority', hint: 'FMCSA operating authority letter' },
  { key: 'INSURANCE_CERT', label: 'Insurance Certificate', hint: 'COI with cargo + auto liability' },
  { key: 'W9', label: 'W-9 (optional)', hint: 'For carrier settlements' },
] as const

const LA_CSS = `
#lbapply{
  position:relative;min-height:100svh;overflow:hidden;display:flex;flex-direction:column;
  background:#f7f5f0;color:#141311;
  font-family:var(--font-body),system-ui,sans-serif;
}
#lbapply *{box-sizing:border-box}
#lbapply a{color:inherit;text-decoration:none}
#lbapply :focus-visible{outline:2px solid rgba(189,68,11,.8);outline-offset:3px}

/* ---------- sheet frame + watermark ---------- */
.lba-frame{position:fixed;inset:14px;z-index:0;pointer-events:none;border:1px solid rgba(20,19,17,.16)}
.lba-frame i{position:absolute;width:13px;height:13px;pointer-events:none}
.lba-frame i::before,.lba-frame i::after{content:'';position:absolute;background:rgba(20,19,17,.34)}
.lba-frame i::before{left:6px;top:0;width:1px;height:13px}
.lba-frame i::after{left:0;top:6px;width:13px;height:1px}
.lba-frame .c1{left:-7px;top:-7px}
.lba-frame .c2{right:-7px;top:-7px}
.lba-frame .c3{left:-7px;bottom:-7px}
.lba-frame .c4{right:-7px;bottom:-7px}
.lba-wm{position:absolute;right:-.03em;bottom:-.12em;z-index:0;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(120px,17vw,250px);line-height:.8;letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1.2px rgba(20,19,17,.055);pointer-events:none;user-select:none}

/* ---------- chrome ---------- */
.lba-head{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:30px clamp(34px,5vw,62px)}
.lba-back{display:inline-flex;align-items:center;gap:9px;height:38px;padding:0 16px;border:1px solid rgba(20,19,17,.24);border-radius:999px;color:rgba(20,19,17,.72);font-family:var(--font-mono),ui-monospace,monospace;font-size:10px;letter-spacing:.18em;text-transform:uppercase;transition:border-color .25s,color .25s,background-color .25s}
.lba-back:hover{border-color:rgba(189,68,11,.6);color:#bd440b;background:rgba(242,101,34,.07)}

/* ---------- main grid ---------- */
.lba-main{position:relative;z-index:1;flex:1;width:100%;max-width:1240px;margin:0 auto;padding:clamp(10px,2.5vh,26px) clamp(34px,5vw,62px) clamp(30px,4vh,44px);display:grid;grid-template-columns:.92fr 1.08fr;gap:clamp(26px,3.5vw,52px);align-items:start}
.lba-main.lba-done{display:flex;align-items:center;justify-content:center}

/* ---------- editorial copy ---------- */
.lba-kicker{display:inline-flex;align-items:center;gap:13px;font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;line-height:1;letter-spacing:.26em;text-transform:uppercase;color:#bd440b}
.lba-kicker::before{content:'';width:36px;height:2px;background:#f26522;flex-shrink:0}
.lba-hl{margin-top:18px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(52px,6.8vw,92px);line-height:.96;letter-spacing:.01em;text-transform:uppercase;color:#141311}
.lba-hl span{display:block}
.lba-hl .lba-acc{color:#f26522}
.lba-rule{margin-top:26px;width:min(320px,80%);height:2px;background:#141311;transform-origin:left;animation:lba-rule .9s cubic-bezier(.7,0,.2,1) .4s backwards}
@keyframes lba-rule{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.lba-lede{margin-top:20px;max-width:440px;font-size:clamp(14.5px,1.15vw,16.5px);line-height:1.62;color:rgba(20,19,17,.62)}
.lba-list{margin:26px 0 0;padding:0;max-width:440px;list-style:none;display:flex;flex-direction:column;gap:13px}
.lba-list li{display:flex;align-items:center;gap:12px;font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;line-height:1.5;letter-spacing:.14em;text-transform:uppercase;color:rgba(20,19,17,.66)}
.lba-list li::before{content:'';width:7px;height:7px;border-radius:50%;background:#f26522;box-shadow:0 0 0 3px rgba(242,101,34,.16);flex-shrink:0}
.lba-meta{margin-top:30px;display:flex;flex-direction:column;gap:9px;border-top:1px solid rgba(20,19,17,.14);padding-top:14px;max-width:440px}
.lba-meta p{margin:0;display:flex;justify-content:space-between;gap:18px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.15em;text-transform:uppercase;color:rgba(20,19,17,.5)}
.lba-meta p b{font-weight:400;color:rgba(20,19,17,.78);text-align:right}

/* ---------- panel ---------- */
.lba-panel{position:relative;width:100%;max-width:520px;background:#fff;border:1px solid #e5dfd2;box-shadow:0 34px 70px -42px rgba(24,18,8,.35), 0 1px 0 rgba(255,255,255,.8) inset;padding:clamp(30px,3.4vw,44px) clamp(26px,3vw,40px) clamp(24px,2.6vw,32px);animation:lba-in .85s cubic-bezier(.2,.7,.2,1) .25s backwards}
.lba-panel::before{content:'';position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,#f26522 0%,rgba(242,101,34,.12) 100%)}
.lba-pk{display:flex;align-items:center;justify-content:space-between;gap:10px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.24em;text-transform:uppercase;color:rgba(20,19,17,.45)}
.lba-pk b{font-weight:400;color:#bd440b}
.lba-title{margin-top:14px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(40px,4.6vw,56px);line-height:.95;letter-spacing:.01em;text-transform:uppercase;color:#141311}
.lba-title .lba-acc{color:#f26522}
.lba-sub{margin-top:12px;font-size:14px;line-height:1.55;color:rgba(20,19,17,.6)}
.lba-sub b{font-weight:500;color:rgba(20,19,17,.85)}

/* ---------- form ---------- */
.lba-form{margin-top:24px;display:flex;flex-direction:column;gap:22px}
.lba-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px 22px}
.lba-field label{display:block;font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:rgba(20,19,17,.85);margin-bottom:7px}
.lba-field label b{font-weight:600;color:#bd440b}
#lbapply .lba-input{width:100%;height:44px;border:0;border-bottom:1px solid #cfc7b2;background:transparent;padding:0 2px;font-family:var(--font-body),system-ui,sans-serif;font-size:15.5px;font-weight:500;color:#141311;transition:border-color .25s,box-shadow .25s;border-radius:0}
#lbapply .lba-input::placeholder{color:rgba(20,19,17,.52)}
#lbapply .lba-input:focus{outline:none;border-bottom-color:#f26522;box-shadow:0 1px 0 0 rgba(242,101,34,.5)}
.lba-fieldwide{grid-column:1/-1}
#lbapply .lba-area{width:100%;min-height:64px;resize:vertical;border:0;border-bottom:1px solid #cfc7b2;background:transparent;padding:8px 2px;font-family:var(--font-body),system-ui,sans-serif;font-size:15px;line-height:1.5;font-weight:500;color:#141311;transition:border-color .25s,box-shadow .25s;border-radius:0}
#lbapply .lba-area::placeholder{color:rgba(20,19,17,.52)}
#lbapply .lba-area:focus{outline:none;border-bottom-color:#f26522;box-shadow:0 1px 0 0 rgba(242,101,34,.5)}

/* ---------- documents ---------- */
.lba-docs{display:flex;flex-direction:column;gap:10px}
#lbapply .lba-doc{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;padding:12px 16px;border:1px dashed rgba(20,19,17,.32);border-radius:2px;background:transparent;cursor:pointer;text-align:left;transition:border-color .25s,background-color .25s,transform .25s}
#lbapply .lba-doc:hover{border-color:#f26522;background:rgba(242,101,34,.05);transform:translateY(-1px)}
.lba-docname{min-width:0}
.lba-docname .t{display:block;font-family:var(--font-mono),ui-monospace,monospace;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:rgba(20,19,17,.9)}
.lba-docname .h{display:block;margin-top:4px;font-size:11.5px;line-height:1.4;color:rgba(20,19,17,.58);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lba-docname .h.lba-hasfile{color:#047857}
.lba-docact{display:inline-flex;align-items:center;gap:8px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.18em;text-transform:uppercase;color:#bd440b;flex-shrink:0}
.lba-docact svg{width:13px;height:13px}
.lba-uploaded{margin:2px 0 0;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:#047857;line-height:1.8;word-break:break-word}

/* ---------- submit ---------- */
#lbapply .lba-btn{position:relative;width:100%;height:50px;border:0;border-radius:999px;cursor:pointer;background:#f26522;color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-weight:600;font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;transition:background-color .25s,transform .25s,opacity .25s}
#lbapply .lba-btn:hover:not(:disabled){background:#e4520d;transform:translateY(-1px)}
#lbapply .lba-btn:active:not(:disabled){transform:translateY(0)}
#lbapply .lba-btn:disabled{opacity:.75;cursor:default}
.lba-btnin{display:flex;align-items:center;justify-content:center;gap:10px}
.lba-btnin svg{width:14px;height:14px;transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lbapply .lba-btn:hover:not(:disabled) .lba-btnin svg{transform:translateX(4px)}
.lba-spin{animation:lba-rot 1s linear infinite}
@keyframes lba-rot{to{transform:rotate(360deg)}}
.lba-fine{margin:2px 0 0;text-align:center;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.14em;line-height:1.8;text-transform:uppercase;color:rgba(20,19,17,.55)}

/* ---------- done state ---------- */
.lba-done-ic{display:flex;height:46px;width:46px;align-items:center;justify-content:center;border-radius:50%;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.4);color:#047857}
.lba-done-ic svg{width:22px;height:22px}

/* ---------- footer ---------- */
.lba-foot{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:0 clamp(34px,5vw,62px) 34px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.22em;text-transform:uppercase;color:rgba(20,19,17,.42)}

/* ---------- entrance ---------- */
.lba-ent{animation:lba-in .8s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes lba-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}

/* ---------- responsive ---------- */
@media (max-width:1020px){
  .lba-main{grid-template-columns:1fr;gap:30px}
}
@media (max-width:600px){
  .lba-frame{inset:9px}
  .lba-head{padding:22px 24px}
  .lba-main{padding:6px 24px 26px}
  .lba-foot{padding:0 24px 26px;justify-content:center;text-align:center}
  .lba-hl{font-size:clamp(44px,13vw,60px)}
  .lba-title{font-size:clamp(36px,10vw,44px)}
  .lba-grid{grid-template-columns:1fr}
  .lba-wm{display:none}
}
@media (prefers-reduced-motion:reduce){
  #lbapply *{animation:none!important;transition:none!important}
  .lba-rule{transform:scaleX(1)}
}
`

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
      <div id="lbapply">
        <style dangerouslySetInnerHTML={{ __html: LA_CSS }} />
        <div className="lba-frame" aria-hidden="true">
          <i className="c1" />
          <i className="c2" />
          <i className="c3" />
          <i className="c4" />
        </div>
        <div className="lba-wm" aria-hidden="true">
          HAUL
        </div>
        <header className="lba-head">
          <LaneBookLogo height={44} tone="ink" />
        </header>
        <main className="lba-main lba-done" aria-label="Application received">
          <section className="lba-panel" style={{ maxWidth: 520 }} aria-label="Application status">
            <div className="lba-done-ic">
              <CheckCircle2 aria-hidden="true" />
            </div>
            <p className="lba-pk" style={{ marginTop: 18 }}>
              <b>Lanebook</b> Carrier network
            </p>
            <h2 className="lba-title">
              Received<span className="lba-acc">.</span>
            </h2>
            <p className="lba-sub">
              {done.legalName} is now in the ops review queue. Our team verifies your authority and insurance
              documents — if approved, portal credentials are sent to <b>{email}</b>.
            </p>
            <div className="lba-meta" style={{ maxWidth: 'none' }}>
              <p>
                <span>Application</span>
                <b>
                  MC {mcNumber} · {city}, {state}
                </b>
              </p>
              <p>
                <span>Status</span>
                <b>In review · 1-2 business days</b>
              </p>
            </div>
            <button type="button" className="lba-btn" style={{ marginTop: 24 }} onClick={() => navigate('dashboard')}>
              <span className="lba-btnin">
                Back to sign in <ArrowRight aria-hidden="true" />
              </span>
            </button>
          </section>
        </main>
      </div>
    )
  }

  return (
    <div id="lbapply">
      <style dangerouslySetInnerHTML={{ __html: LA_CSS }} />

      {/* sheet frame + registration marks */}
      <div className="lba-frame" aria-hidden="true">
        <i className="c1" />
        <i className="c2" />
        <i className="c3" />
        <i className="c4" />
      </div>
      <div className="lba-wm" aria-hidden="true">
        HAUL
      </div>

      {/* chrome */}
      <header className="lba-head lba-ent" style={{ animationDelay: '0.05s' }}>
        <LaneBookLogo height={44} tone="ink" />
        <button type="button" className="lba-back" onClick={() => navigate('dashboard')}>
          <span aria-hidden="true">&larr;</span> Back to sign in
        </button>
      </header>

      <main className="lba-main" aria-label="Carrier application">
        {/* editorial copy */}
        <div className="lba-copy">
          <p className="lba-kicker lba-ent" style={{ animationDelay: '0.12s' }}>
            Carrier network — application
          </p>
          <h1 className="lba-hl">
            <span className="lba-ent" style={{ animationDelay: '0.18s' }}>
              Haul with
            </span>
            <span className="lba-acc lba-ent" style={{ animationDelay: '0.26s' }}>
              Lanebook.
            </span>
          </h1>
          <div className="lba-rule" aria-hidden="true" />
          <p className="lba-lede lba-ent" style={{ animationDelay: '0.4s' }}>
            Receive tendered loads in your rate inbox, accept with one click, and get paid on verified
            paperwork. One approval, every lane.
          </p>
          <ul className="lba-list lba-ent" style={{ animationDelay: '0.48s' }}>
            {['Tendered loads with transparent rates', 'One-click rate confirmation acceptance', 'Document compliance tracked for you'].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="lba-meta lba-ent" style={{ animationDelay: '0.56s' }}>
            <p>
              <span>Review</span>
              <b>Operations-verified · 1-2 business days</b>
            </p>
            <p>
              <span>Onboarding</span>
              <b>MC authority · COI · W-9</b>
            </p>
          </div>
        </div>

        {/* panel */}
        <section className="lba-panel" aria-label="Carrier application form">
          <p className="lba-pk">
            <b>Lanebook</b> Carrier onboarding
          </p>
          <h2 className="lba-title">
            Apply now<span className="lba-acc">.</span>
          </h2>
          <p className="lba-sub">Company details, authority and insurance documents.</p>

          <form className="lba-form" onSubmit={submit}>
            <div className="lba-grid">
              <div className="lba-field">
                <label htmlFor="ca-legalName">Legal company name <b>*</b></label>
                <input
                  id="ca-legalName"
                  className="lba-input"
                  placeholder="Sunrise Logistics Inc."
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-dbaName">DBA name</label>
                <input
                  id="ca-dbaName"
                  className="lba-input"
                  placeholder="Sunrise"
                  value={dbaName}
                  onChange={(e) => setDbaName(e.target.value)}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-mcNumber">MC number <b>*</b></label>
                <input
                  id="ca-mcNumber"
                  className="lba-input"
                  placeholder="1098233"
                  inputMode="numeric"
                  value={mcNumber}
                  onChange={(e) => setMcNumber(e.target.value.replace(/[^0-9]/g, ''))}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-dotNumber">DOT number</label>
                <input
                  id="ca-dotNumber"
                  className="lba-input"
                  placeholder="3729110"
                  inputMode="numeric"
                  value={dotNumber}
                  onChange={(e) => setDotNumber(e.target.value.replace(/[^0-9]/g, ''))}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-email">Dispatch email <b>*</b></label>
                <input
                  id="ca-email"
                  className="lba-input"
                  type="email"
                  autoComplete="email"
                  placeholder="dispatch@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-phone">Phone <b>*</b></label>
                <input
                  id="ca-phone"
                  className="lba-input"
                  placeholder="+1 213 555 0186"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-city">City <b>*</b></label>
                <input
                  id="ca-city"
                  className="lba-input"
                  placeholder="Long Beach"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div className="lba-field">
                <label htmlFor="ca-state">State <b>*</b></label>
                <input
                  id="ca-state"
                  className="lba-input"
                  placeholder="CA"
                  maxLength={60}
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                />
              </div>
              <div className="lba-field lba-fieldwide">
                <label htmlFor="ca-fleetNotes">Fleet profile (optional)</label>
                <textarea
                  id="ca-fleetNotes"
                  className="lba-area"
                  rows={2}
                  placeholder="12 trucks, reefer focus, California + Southwest lanes…"
                  value={fleetNotes}
                  onChange={(e) => setFleetNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="lba-field">
              <label>Documents</label>
              <div className="lba-docs">
                {DOC_FIELDS.map((d) => (
                  <div key={d.key}>
                    <input
                      ref={(el) => { inputsRef.current[d.key] = el }}
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => pickFile(d.key, e.target.files?.[0] ?? null)}
                    />
                    <button type="button" className="lba-doc" onClick={() => inputsRef.current[d.key]?.click()}>
                      <span className="lba-docname">
                        <span className="t">{d.label}</span>
                        <span className={`h${files[d.key] ? ' lba-hasfile' : ''}`}>
                          {files[d.key] ? files[d.key]!.name : d.hint}
                        </span>
                      </span>
                      <span className="lba-docact">
                        <FileUp aria-hidden="true" />
                        {files[d.key] ? 'Replace' : 'Upload'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              {Object.entries(files).filter(([, f]) => f).length > 0 && (
                <p className="lba-uploaded">
                  Attached — {Object.entries(files).filter(([, f]) => f).map(([, f]) => f!.name).join(' · ')}
                </p>
              )}
            </div>

            <button type="submit" className="lba-btn" disabled={apply.isPending}>
              <span className="lba-btnin">
                {apply.isPending ? (
                  <>
                    <Loader2 className="lba-spin" aria-hidden="true" /> Submitting
                  </>
                ) : (
                  <>
                    Submit application <ArrowRight aria-hidden="true" />
                  </>
                )}
              </span>
            </button>
            <p className="lba-fine">
              By submitting you confirm your authority and insurance documents are current.
            </p>
          </form>
        </section>
      </main>

      {/* footer strip */}
      <footer className="lba-foot lba-ent" style={{ animationDelay: '0.62s' }}>
        <span>&copy; 2025 Lanebook Freight Systems</span>
        <span>One approval · Every lane</span>
      </footer>
    </div>
  )
}
