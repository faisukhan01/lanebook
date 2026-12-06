'use client'

/*
 * LaneBook sign-in — the quiet door.
 *
 * Simple premium editorial: warm paper sheet, hairline frame, Barlow
 * Condensed display type, IBM Plex Mono labels and the amber accent —
 * the same language as the landing page. One clean white panel carries
 * the form; a small keyline-framed live feed keeps the freight texture.
 * No tilt, no orbs, no glare — just type, hairlines and light.
 */

import { api, ApiClientError, type SessionUser } from '@/lib/api-client'
import { HOME_PAGE, useAppStore } from '@/lib/store/app-store'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Loader2, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'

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
.lbg-main{position:relative;z-index:1;flex:1;width:100%;max-width:1180px;margin:0 auto;padding:clamp(10px,2.5vh,26px) clamp(34px,5vw,62px) clamp(30px,4vh,44px);display:grid;grid-template-columns:1.08fr .92fr;grid-template-rows:1fr auto;grid-template-areas:'copy panel' 'media panel';gap:clamp(26px,3.5vw,52px);align-items:start}

.lbg-copy{grid-area:copy}
.lbg-kicker{display:inline-flex;align-items:center;gap:13px;font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;line-height:1;letter-spacing:.26em;text-transform:uppercase;color:#bd440b}
.lbg-kicker::before{content:'';width:36px;height:2px;background:#f26522;flex-shrink:0}
.lbg-hl{margin-top:18px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(52px,6.8vw,92px);line-height:.96;letter-spacing:.01em;text-transform:uppercase;color:#141311}
.lbg-hl span{display:block}
.lbg-hl .lbg-acc{color:#f26522}
.lbg-rule{margin-top:26px;width:min(320px,80%);height:2px;background:#141311;transform-origin:left;animation:lbg-rule .9s cubic-bezier(.7,0,.2,1) .4s backwards}
@keyframes lbg-rule{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.lbg-lede{margin-top:20px;max-width:430px;font-size:clamp(14.5px,1.15vw,16.5px);line-height:1.62;color:rgba(20,19,17,.62)}

/* ---------- live feed chip ---------- */
.lbg-media{grid-area:media;max-width:460px}
.lbg-vframe{position:relative;aspect-ratio:16/9;overflow:hidden;background:#141210;border:1px solid rgba(20,19,17,.35)}
.lbg-vframe video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 45%}
.lbg-vframe::after{content:'';position:absolute;inset:10px;border:1px solid rgba(255,255,255,.34);pointer-events:none}
.lbg-scan{position:absolute;inset:0;z-index:1;pointer-events:none;animation:lbg-scan-m 7.5s linear 1.2s infinite}
.lbg-scan::before{content:'';position:absolute;left:0;right:0;top:0;height:1px;background:linear-gradient(90deg,transparent 0,rgba(242,101,34,.6) 50%,transparent 100%)}
@keyframes lbg-scan-m{0%{transform:translateY(-100%)}100%{transform:translateY(100%)}}
.lbg-vcap{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:rgba(20,19,17,.55)}
.lbg-vlive{display:inline-flex;align-items:center;gap:9px;color:rgba(20,19,17,.78)}
.lbg-dot{width:7px;height:7px;border-radius:50%;background:#f26522;box-shadow:0 0 0 0 rgba(242,101,34,.5);animation:lbg-pulse 2.2s ease-out infinite;flex-shrink:0}
@keyframes lbg-pulse{0%{box-shadow:0 0 0 0 rgba(242,101,34,.5)}70%{box-shadow:0 0 0 8px rgba(242,101,34,0)}100%{box-shadow:0 0 0 0 rgba(242,101,34,0)}}
.lbg-meta{margin-top:18px;display:flex;flex-direction:column;gap:9px;border-top:1px solid rgba(20,19,17,.14);padding-top:14px}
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
.lbg-field label{display:block;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.22em;text-transform:uppercase;color:rgba(20,19,17,.5);margin-bottom:6px}
#lblogin .lbg-input{width:100%;height:46px;border:0;border-bottom:1px solid #ddd6c7;background:transparent;padding:0 2px;font-family:var(--font-body),system-ui,sans-serif;font-size:15.5px;color:#141311;transition:border-color .25s,box-shadow .25s;border-radius:0}
#lblogin .lbg-input::placeholder{color:rgba(20,19,17,.3)}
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

#lblogin .lbg-haulwrap{margin-top:22px}
#lblogin .lbg-haul{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;height:52px;padding:0 20px 0 22px;border:0;border-radius:999px;cursor:pointer;background:#141311;color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-weight:600;font-size:10px;letter-spacing:.11em;text-transform:uppercase;transition:background-color .25s,transform .25s,box-shadow .25s}
#lblogin .lbg-haul:hover{background:#bd440b;transform:translateY(-1px);box-shadow:0 14px 30px -16px rgba(242,101,34,.6)}
#lblogin .lbg-haul:active{transform:translateY(0)}
.lbg-haulin{display:flex;align-items:center;gap:11px;min-width:0}
.lbg-haulin svg{width:16px;height:16px;color:#f26522;flex-shrink:0;transition:color .25s}
#lblogin .lbg-haul:hover .lbg-haulin svg{color:#fff}
#lblogin .lbg-haul .lbg-haul-a{width:15px;height:15px;color:#fff;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round;transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lblogin .lbg-haul:hover .lbg-haul-a{transform:translateX(4px)}

/* ---------- footer ---------- */
.lbg-foot{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:0 clamp(34px,5vw,62px) 34px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9px;letter-spacing:.22em;text-transform:uppercase;color:rgba(20,19,17,.42)}

/* ---------- entrance ---------- */
.lbg-ent{animation:lbg-in .8s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes lbg-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}

/* ---------- responsive ---------- */
@media (max-width:1020px){
  .lbg-main{grid-template-columns:1fr;grid-template-areas:'copy' 'panel' 'media';gap:30px}
  .lbg-panel{max-width:520px;justify-self:start}
  .lbg-media{max-width:520px}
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

  // respect reduced motion: park the looping feed
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      const v = document.querySelector<HTMLVideoElement>('#lblogin .lbg-vframe video')
      v?.pause()
    }
  }, [])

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

          <div className="lbg-haulwrap">
            <p className="lbg-div">New to Lanebook · Join the network</p>
            <button type="button" className="lbg-haul" onClick={() => navigate('apply-carrier')}>
              <span className="lbg-haulin">
                <Truck aria-hidden="true" />
                Haul with Lanebook — apply as a carrier
              </span>
              <ArrowRight className="lbg-haul-a" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* live feed chip */}
        <div className="lbg-media lbg-ent" style={{ animationDelay: '0.5s' }} aria-hidden="true">
          <div className="lbg-vframe">
            <video
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              poster="/videos/hero-poster.jpg"
            >
              <source src="/videos/hero-day.mp4" type="video/mp4" />
            </video>
            <div className="lbg-scan" aria-hidden="true" />
          </div>
          <div className="lbg-vcap">
            <span className="lbg-vlive">
              <span className="lbg-dot" />
              Live feed — M-2 interchange
            </span>
            <span>CAM 07 · DAYLIGHT</span>
          </div>
          <div className="lbg-meta">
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
