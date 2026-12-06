'use client'

/*
 * LaneBook sign-in — the quiet door.
 *
 * Simple premium editorial: warm paper sheet, hairline frame, Barlow
 * Condensed display type, IBM Plex Mono labels and the #f26522 accent —
 * the same language as the landing page. One clean white panel carries
 * the form. The old live-feed video is gone; its slot now carries the
 * "Haul with Lanebook" key — a physical 3D call to action floating on
 * a dark stage with a sheen sweep and a driving route dot.
 */

import { api, ApiClientError, type SessionUser } from '@/lib/api-client'
import { HOME_PAGE, useAppStore } from '@/lib/store/app-store'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Loader2, Truck } from 'lucide-react'
import { useState } from 'react'

const DEMO_ACCOUNTS = [
  { label: 'Ops', email: 'admin@lanebook.io', password: 'Lanebook!2025' },
  { label: 'Customer', email: 'demo@meridianfoods.com', password: 'Customer!2025' },
  { label: 'Carrier', email: 'dispatch@ridgelinetransport.com', password: 'Carrier!2025' },
]

const LG_CSS = `
#lblogin{
  position:relative;min-height:100svh;overflow:hidden;display:flex;flex-direction:column;
  background:#f7f5f0;color:#141311;
  font-family:var(--font-body),system-ui,sans-serif;
}
#lblogin *{box-sizing:border-box}
#lblogin a{color:inherit;text-decoration:none}
#lblogin :focus-visible{outline:2px solid rgba(189,68,11,.8);outline-offset:3px}

/* ---------- sheet frame + watermark ---------- */
.lbg-frame{position:fixed;inset:14px;z-index:0;pointer-events:none;border:1px solid rgba(20,19,17,.16)}
.lbg-frame i{position:absolute;width:13px;height:13px;pointer-events:none}
.lbg-frame i::before,.lbg-frame i::after{content:'';position:absolute;background:rgba(20,19,17,.34)}
.lbg-frame i::before{left:6px;top:0;width:1px;height:13px}
.lbg-frame i::after{left:0;top:6px;width:13px;height:1px}
.lbg-frame .c1{left:-7px;top:-7px}
.lbg-frame .c2{right:-7px;top:-7px}
.lbg-frame .c3{left:-7px;bottom:-7px}
.lbg-frame .c4{right:-7px;bottom:-7px}
.lbg-wm{position:absolute;right:-.03em;bottom:-.12em;z-index:0;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(120px,17vw,250px);line-height:.8;letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1.2px rgba(20,19,17,.055);pointer-events:none;user-select:none}

/* ---------- chrome ---------- */
.lbg-head{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:30px clamp(34px,5vw,62px)}
.lbg-back{display:inline-flex;align-items:center;gap:9px;height:38px;padding:0 16px;border:1px solid rgba(20,19,17,.24);border-radius:999px;color:rgba(20,19,17,.72);font-family:var(--font-mono),ui-monospace,monospace;font-size:10px;letter-spacing:.18em;text-transform:uppercase;transition:border-color .25s,color .25s,background-color .25s}
.lbg-back:hover{border-color:rgba(189,68,11,.6);color:#bd440b;background:rgba(242,101,34,.07)}

/* ---------- main grid ---------- */
.lbg-main{position:relative;z-index:1;flex:1;width:100%;max-width:1180px;margin:0 auto;padding:clamp(10px,2.5vh,26px) clamp(34px,5vw,62px) clamp(30px,4vh,44px);display:grid;grid-template-columns:1.08fr .92fr;grid-template-rows:1fr auto;grid-template-areas:'copy panel' 'cta panel';gap:clamp(26px,3.5vw,52px);align-items:start}

.lbg-copy{grid-area:copy}
.lbg-kicker{display:inline-flex;align-items:center;gap:13px;font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;line-height:1;letter-spacing:.26em;text-transform:uppercase;color:#bd440b}
.lbg-kicker::before{content:'';width:36px;height:2px;background:#f26522;flex-shrink:0}
.lbg-hl{margin-top:18px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(52px,6.8vw,92px);line-height:.96;letter-spacing:.01em;text-transform:uppercase;color:#141311}
.lbg-hl span{display:block}
.lbg-hl .lbg-acc{color:#f26522}
.lbg-rule{margin-top:26px;width:min(320px,80%);height:2px;background:#141311;transform-origin:left;animation:lbg-rule .9s cubic-bezier(.7,0,.2,1) .4s backwards}
@keyframes lbg-rule{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.lbg-lede{margin-top:20px;max-width:430px;font-size:clamp(14.5px,1.15vw,16.5px);line-height:1.62;color:rgba(20,19,17,.62)}

/* ---------- 3D haul key ---------- */
.lbg-cta3d{grid-area:cta;max-width:460px;width:100%}
.lbg-cta-stage{position:relative;overflow:hidden;background:#141210;border:1px solid rgba(20,19,17,.35);padding:clamp(26px,3vw,38px) clamp(22px,2.6vw,32px) clamp(24px,2.6vw,30px);display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center}
.lbg-cta-stage::before{content:'';position:absolute;inset:10px;border:1px solid rgba(255,255,255,.16);pointer-events:none;z-index:1}
.lbg-cta-stage::after{content:'';position:absolute;inset:0;background:radial-gradient(90% 74% at 50% 30%,rgba(242,101,34,.2),transparent 62%),repeating-linear-gradient(90deg,rgba(255,255,255,.045) 0 1px,transparent 1px 44px);pointer-events:none}
.lbg-scan{position:absolute;inset:0;z-index:1;pointer-events:none;animation:lbg-scan-m 7.5s linear 1.2s infinite}
.lbg-scan::before{content:'';position:absolute;left:0;right:0;top:0;height:1px;background:linear-gradient(90deg,transparent 0,rgba(242,101,34,.55) 50%,transparent 100%)}
@keyframes lbg-scan-m{0%{transform:translateY(-100%)}100%{transform:translateY(100%)}}
.lbg-cta-cap{position:relative;z-index:2;display:inline-flex;align-items:center;gap:9px;margin:0;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.2em;text-transform:uppercase;color:rgba(255,255,255,.62)}
.lbg-dot{width:7px;height:7px;border-radius:50%;background:#f26522;box-shadow:0 0 0 0 rgba(242,101,34,.5);animation:lbg-pulse 2.2s ease-out infinite;flex-shrink:0}
@keyframes lbg-pulse{0%{box-shadow:0 0 0 0 rgba(242,101,34,.5)}70%{box-shadow:0 0 0 8px rgba(242,101,34,0)}100%{box-shadow:0 0 0 0 rgba(242,101,34,0)}}

/* the key itself — physical, pressable, sheen-swept */
#lblogin .lbg-cta3d-btn{position:relative;z-index:2;display:flex;align-items:center;justify-content:center;gap:14px;width:100%;max-width:360px;height:74px;border:0;cursor:pointer;border-radius:20px;color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-weight:700;font-size:13px;letter-spacing:.2em;text-transform:uppercase;background:linear-gradient(180deg,#f8894f 0%,#f26522 52%,#e4520d 100%);box-shadow:0 8px 0 0 #a63a08,0 26px 46px -14px rgba(242,101,34,.55),inset 0 1px 0 rgba(255,255,255,.5),inset 0 -2px 0 rgba(122,42,6,.55);transition:transform .16s cubic-bezier(.34,1.56,.64,1),box-shadow .16s;overflow:hidden;translate:0 0;animation:lbg-float 3.6s ease-in-out infinite}
#lblogin .lbg-cta3d-btn:hover{transform:translateY(-3px);box-shadow:0 11px 0 0 #a63a08,0 36px 58px -14px rgba(242,101,34,.65),inset 0 1px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(122,42,6,.55)}
#lblogin .lbg-cta3d-btn:active{transform:translateY(5px);box-shadow:0 3px 0 0 #a63a08,0 14px 26px -10px rgba(242,101,34,.5),inset 0 1px 0 rgba(255,255,255,.4),inset 0 -1px 0 rgba(122,42,6,.5);transition-duration:.06s}
@keyframes lbg-float{0%,100%{translate:0 0}50%{translate:0 -6px}}
#lblogin .lbg-cta3d-btn::before{content:'';position:absolute;top:3px;left:3px;right:3px;height:46%;border-radius:16px 16px 999px 999px/16px 16px 26px 26px;background:linear-gradient(180deg,rgba(255,255,255,.36),rgba(255,255,255,.05));pointer-events:none}
#lblogin .lbg-cta3d-btn::after{content:'';position:absolute;top:-40%;bottom:-40%;left:-70%;width:42%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.5),transparent);transform:skewX(-18deg);animation:lbg-sheen 3.8s cubic-bezier(.45,0,.25,1) 1.4s infinite;pointer-events:none}
@keyframes lbg-sheen{0%{left:-70%}52%,100%{left:150%}}
.lbg-cta-trk{width:26px;height:26px;flex-shrink:0;filter:drop-shadow(0 2px 3px rgba(122,42,6,.55));transition:transform .45s cubic-bezier(.2,.7,.2,1)}
#lblogin .lbg-cta3d-btn:hover .lbg-cta-trk{transform:translateX(7px)}
.lbg-cta-arrow{width:16px;height:16px;flex-shrink:0;transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lblogin .lbg-cta3d-btn:hover .lbg-cta-arrow{transform:translateX(4px)}

/* route strip + chips on the stage */
.lbg-cta-route{position:relative;z-index:1;width:min(340px,92%);height:14px}
.lbg-cta-route::before{content:'';position:absolute;left:0;right:0;top:6px;border-top:2px dashed rgba(255,255,255,.26)}
.lbg-cta-route::after{content:'';position:absolute;top:2px;left:-4%;width:9px;height:9px;border-radius:50%;background:#f4824c;box-shadow:0 0 12px rgba(242,101,34,.95);animation:lbg-drive 3.4s linear infinite}
@keyframes lbg-drive{0%{left:-4%;opacity:0}10%{opacity:1}90%{opacity:1}100%{left:100%;opacity:0}}
.lbg-cta-sub{position:relative;z-index:1;margin:0;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.2em;text-transform:uppercase;color:rgba(255,255,255,.55);line-height:1.7}
.lbg-cta-chips{position:relative;z-index:1;display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.lbg-cta-chips span{display:inline-flex;align-items:center;height:26px;padding:0 12px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(255,255,255,.05);font-family:var(--font-mono),ui-monospace,monospace;font-size:8.5px;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.75)}

.lbg-meta{margin-top:16px;display:flex;flex-direction:column;gap:9px;border-top:1px solid rgba(20,19,17,.14);padding-top:14px}
.lbg-meta p{margin:0;display:flex;justify-content:space-between;gap:18px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.15em;text-transform:uppercase;color:rgba(20,19,17,.5)}
.lbg-meta p b{font-weight:400;color:rgba(20,19,17,.78)}

/* ---------- panel ---------- */
.lbg-panel{grid-area:panel;position:relative;width:100%;max-width:464px;justify-self:end;background:#fff;border:1px solid #e5dfd2;box-shadow:0 34px 70px -42px rgba(24,18,8,.35), 0 1px 0 rgba(255,255,255,.8) inset;padding:clamp(30px,3.4vw,44px) clamp(26px,3vw,40px) clamp(24px,2.6vw,32px);animation:lbg-in .85s cubic-bezier(.2,.7,.2,1) .25s backwards}
.lbg-panel::before{content:'';position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,#f26522 0%,rgba(242,101,34,.12) 100%)}
.lbg-pk{display:flex;align-items:center;justify-content:space-between;gap:10px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.24em;text-transform:uppercase;color:rgba(20,19,17,.45)}
.lbg-pk b{font-weight:400;color:#bd440b}
.lbg-title{margin-top:14px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(40px,4.6vw,56px);line-height:.95;letter-spacing:.01em;text-transform:uppercase;color:#141311}
.lbg-title .lbg-acc{color:#f26522}
.lbg-sub{margin-top:12px;font-size:14px;line-height:1.55;color:rgba(20,19,17,.6)}

.lbg-form{margin-top:26px;display:flex;flex-direction:column;gap:20px}
.lbg-field label{display:block;font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:rgba(20,19,17,.85);margin-bottom:7px}
#lblogin .lbg-input{width:100%;height:46px;border:0;border-bottom:1px solid #cfc7b2;background:transparent;padding:0 2px;font-family:var(--font-body),system-ui,sans-serif;font-size:15.5px;font-weight:500;color:#141311;transition:border-color .25s,box-shadow .25s;border-radius:0}
#lblogin .lbg-input::placeholder{color:rgba(20,19,17,.5)}
#lblogin .lbg-input:focus{outline:none;border-bottom-color:#f26522;box-shadow:0 1px 0 0 rgba(242,101,34,.5)}

#lblogin .lbg-btn{position:relative;margin-top:4px;width:100%;height:50px;border:0;border-radius:999px;cursor:pointer;background:#f26522;color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-weight:600;font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;transition:background-color .25s,transform .25s,opacity .25s}
#lblogin .lbg-btn:hover:not(:disabled){background:#e4520d;transform:translateY(-1px)}
#lblogin .lbg-btn:active:not(:disabled){transform:translateY(0)}
#lblogin .lbg-btn:disabled{opacity:.75;cursor:default}
.lbg-btnin{display:flex;align-items:center;justify-content:center;gap:10px}
.lbg-btnin svg{width:14px;height:14px;transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lblogin .lbg-btn:hover:not(:disabled) .lbg-btnin svg{transform:translateX(4px)}

.lbg-div{display:flex;align-items:center;gap:13px;margin:24px 0 14px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.24em;text-transform:uppercase;color:rgba(20,19,17,.4)}
.lbg-div::before,.lbg-div::after{content:'';flex:1;height:1px;background:rgba(20,19,17,.14)}
.lbg-demo{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
#lblogin .lbg-demo button{height:42px;border:1px solid rgba(20,19,17,.22);border-radius:999px;background:transparent;color:rgba(20,19,17,.72);font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.18em;text-transform:uppercase;cursor:pointer;transition:border-color .25s,color .25s,background-color .25s,transform .25s}
#lblogin .lbg-demo button:hover{border-color:#f26522;color:#bd440b;background:rgba(242,101,34,.08);transform:translateY(-1px)}

/* ---------- footer ---------- */
.lbg-foot{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:0 clamp(34px,5vw,62px) 34px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.22em;text-transform:uppercase;color:rgba(20,19,17,.42)}

/* ---------- entrance ---------- */
.lbg-ent{animation:lbg-in .8s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes lbg-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}

/* ---------- responsive ---------- */
@media (max-width:1020px){
  .lbg-main{grid-template-columns:1fr;grid-template-areas:'copy' 'panel' 'cta';gap:30px}
  .lbg-panel{max-width:520px;justify-self:start}
  .lbg-cta3d{max-width:520px}
  .lbg-lede{max-width:520px}
}
@media (max-width:600px){
  .lbg-frame{inset:9px}
  .lbg-head{padding:22px 24px}
  .lbg-main{padding:6px 24px 26px}
  .lbg-foot{padding:0 24px 26px;justify-content:center;text-align:center}
  .lbg-hl{font-size:clamp(44px,13vw,60px)}
  .lbg-title{font-size:clamp(36px,10vw,44px)}
  .lbg-wm{display:none}
}
@media (prefers-reduced-motion:reduce){
  #lblogin *{animation:none!important;transition:none!important}
  .lbg-rule{transform:scaleX(1)}
}
`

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
      navigate(HOME_PAGE[data.user.role])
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
    toast.info(`${acc.label} demo credentials filled`)
  }

  return (
    <div id="lblogin">
      <style dangerouslySetInnerHTML={{ __html: LG_CSS }} />

      {/* sheet frame + registration marks */}
      <div className="lbg-frame" aria-hidden="true">
        <i className="c1" />
        <i className="c2" />
        <i className="c3" />
        <i className="c4" />
      </div>
      <div className="lbg-wm" aria-hidden="true">
        ACCESS
      </div>

      {/* chrome */}
      <header className="lbg-head lbg-ent" style={{ animationDelay: '0.05s' }}>
        <LaneBookLogo height={44} tone="ink" />
        <button type="button" className="lbg-back" onClick={() => navigate('landing')}>
          <span aria-hidden="true">&larr;</span> Back to site
        </button>
      </header>

      <main className="lbg-main" aria-label="Sign in to LaneBook">
        {/* editorial copy */}
        <div className="lbg-copy">
          <p className="lbg-kicker lbg-ent" style={{ animationDelay: '0.12s' }}>
            Operations portal — secure access
          </p>
          <h1 className="lbg-hl">
            <span className="lbg-ent" style={{ animationDelay: '0.18s' }}>
              One door.
            </span>
            <span className="lbg-acc lbg-ent" style={{ animationDelay: '0.26s' }}>
              Every lane.
            </span>
          </h1>
          <div className="lbg-rule" aria-hidden="true" />
          <p className="lbg-lede lbg-ent" style={{ animationDelay: '0.4s' }}>
            Quote, dispatch, track and settle your freight — one console for every leg, from
            pickup to proof of delivery.
          </p>
        </div>

        {/* panel */}
        <section className="lbg-panel" aria-label="Sign in form">
          <p className="lbg-pk">
            <b>Lanebook</b> Portal
          </p>
          <h2 className="lbg-title">
            Welcome back<span className="lbg-acc">.</span>
          </h2>
          <p className="lbg-sub">Sign in to pick up where your freight left off.</p>

          <form className="lbg-form" onSubmit={submit}>
            <div className="lbg-field">
              <label htmlFor="lg-email">Email</label>
              <input
                id="lg-email"
                className="lbg-input"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="lbg-field">
              <label htmlFor="lg-password">Password</label>
              <input
                id="lg-password"
                className="lbg-input"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" className="lbg-btn" disabled={login.isPending}>
              <span className="lbg-btnin">
                {login.isPending ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" /> Authenticating
                  </>
                ) : (
                  <>
                    Enter portal <ArrowRight aria-hidden="true" />
                  </>
                )}
              </span>
            </button>
          </form>

          <p className="lbg-div">Demo access · one click fill</p>
          <div className="lbg-demo">
            {DEMO_ACCOUNTS.map((acc) => (
              <button key={acc.label} type="button" onClick={() => quickFill(acc)}>
                {acc.label}
              </button>
            ))}
          </div>
        </section>

        {/* haul key — the 3D CTA where the live feed used to live */}
        <div className="lbg-cta3d lbg-ent" style={{ animationDelay: '0.5s' }}>
          <div className="lbg-cta-stage">
            <p className="lbg-cta-cap">
              <span className="lbg-dot" aria-hidden="true" />
              Carriers wanted — join the network
            </p>
            <button
              type="button"
              className="lbg-cta3d-btn"
              onClick={() => navigate('apply-carrier')}
              aria-label="Haul with Lanebook — apply as a carrier"
            >
              <Truck aria-hidden="true" className="lbg-cta-trk" />
              <span>Haul with Lanebook</span>
              <ArrowRight aria-hidden="true" className="lbg-cta-arrow" />
            </button>
            <div className="lbg-cta-route" aria-hidden="true" />
            <p className="lbg-cta-sub">Apply as a carrier · 2-minute form · Ops-verified onboarding</p>
            <div className="lbg-cta-chips" aria-hidden="true">
              <span>1-click tenders</span>
              <span>48h review</span>
              <span>Weekly settlements</span>
            </div>
            <div className="lbg-scan" aria-hidden="true" />
          </div>
          <div className="lbg-meta" aria-hidden="true">
            <p>
              <span>Session</span>
              <b>Encrypted · JWT / TLS</b>
            </p>
            <p>
              <span>Network</span>
              <b>LHE — RTM — SSZ</b>
            </p>
          </div>
        </div>
      </main>

      {/* footer strip */}
      <footer className="lbg-foot lbg-ent" style={{ animationDelay: '0.62s' }}>
        <span>&copy; 2025 Lanebook Freight Systems</span>
        <span>All legs. One record.</span>
      </footer>
    </div>
  )
}
