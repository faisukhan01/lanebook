'use client'

/*
 * LaneBook sign-in — cinematic portal access.
 *
 * Full-bleed real dusk city-highway flyover (stock footage, not AI) under a
 * dark cinematic grade. A single floating glass card carries the whole form:
 * real 3D mouse tilt (lerped, springy) with per-layer translateZ parallax, a
 * cursor-tracked glare, amber light orbs, and three glass "ops telemetry"
 * chips floating in the scene. No marketing wall — just the door.
 */

import { api, ApiClientError, type SessionUser } from '@/lib/api-client'
import { useAppStore } from '@/lib/store/app-store'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowRight,
  CircleDollarSign,
  FileCheck2,
  Loader2,
  LockKeyhole,
  Mail,
  Truck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const DEMO_ACCOUNTS = [
  { label: 'Ops', email: 'admin@lanebook.io', password: 'Lanebook!2025' },
  { label: 'Customer', email: 'demo@meridianfoods.com', password: 'Customer!2025' },
  { label: 'Carrier', email: 'dispatch@ridgelinetransport.com', password: 'Carrier!2025' },
]

const LG_CSS = `
#lblogin{
  position:relative;min-height:100svh;overflow:hidden;display:flex;flex-direction:column;
  background:#0b0a08;color:#fff;
  font-family:var(--font-body),system-ui,sans-serif;
}
#lblogin *{box-sizing:border-box}
#lblogin :focus-visible{outline:2px solid rgba(245,158,11,.85);outline-offset:3px}
#lblogin a{color:inherit;text-decoration:none}

/* ---------- scene ---------- */
.lbg-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 45%;will-change:transform;animation:lbg-vin 1.6s ease-out backwards}
@keyframes lbg-vin{from{opacity:0;transform:scale(1.045)}to{opacity:1;transform:none}}
.lbg-shade{position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(125% 95% at 50% 42%, rgba(11,8,5,0) 0%, rgba(11,8,5,.44) 58%, rgba(11,8,5,.8) 100%),
  linear-gradient(180deg, rgba(11,8,5,.66) 0%, rgba(11,8,5,.2) 30%, rgba(11,8,5,.24) 62%, rgba(11,8,5,.72) 100%)}
.lbg-dots{position:absolute;inset:0;pointer-events:none;background-image:radial-gradient(circle at 1px 1px, rgba(255,255,255,.15) 1px, transparent 0);background-size:26px 26px;-webkit-mask-image:radial-gradient(75% 62% at 50% 45%, transparent 32%, #000 100%);mask-image:radial-gradient(75% 62% at 50% 45%, transparent 32%, #000 100%)}
.lbg-orb{position:absolute;border-radius:50%;filter:blur(72px);pointer-events:none}
.lbg-orb.o1{width:46vw;height:46vw;left:-16vw;top:-20vw;background:radial-gradient(circle, rgba(245,158,11,.32), transparent 66%);animation:lbg-drift 16s ease-in-out infinite alternate}
.lbg-orb.o2{width:40vw;height:40vw;right:-14vw;bottom:-18vw;background:radial-gradient(circle, rgba(217,119,6,.26), transparent 66%);animation:lbg-drift 19s ease-in-out -6s infinite alternate-reverse}
@keyframes lbg-drift{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(4vw,3vh,0) scale(1.14)}}

/* ---------- chrome ---------- */
.lbg-head{position:relative;z-index:6;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:22px clamp(18px,4vw,44px)}
.lbg-back{display:inline-flex;align-items:center;gap:9px;height:38px;padding:0 17px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.05);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:rgba(255,255,255,.82);font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;transition:border-color .25s,color .25s,background-color .25s}
.lbg-back:hover{border-color:rgba(245,158,11,.65);color:#fbbf24;background:rgba(245,158,11,.08)}

.lbg-foot{position:relative;z-index:6;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:16px clamp(18px,4vw,44px) calc(20px + env(safe-area-inset-bottom,0px));font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.42)}

/* ---------- stage ---------- */
.lbg-stage{position:relative;z-index:4;flex:1;display:flex;align-items:center;justify-content:center;padding:clamp(14px,4vh,40px) 18px;perspective:1200px}

/* floating telemetry chips */
.lbg-chip{position:absolute;z-index:3;display:flex;align-items:center;gap:11px;padding:12px 17px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(20,16,10,.55);-webkit-backdrop-filter:blur(12px) saturate(1.2);backdrop-filter:blur(12px) saturate(1.2);font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.15em;text-transform:uppercase;color:rgba(255,255,255,.75);box-shadow:0 18px 42px -18px rgba(0,0,0,.65);pointer-events:none;will-change:transform}
.lbg-chip svg{width:15px;height:15px;stroke:#fbbf24;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
.lbg-chip.c1{left:6%;top:24%;animation:lbg-float 7s ease-in-out infinite}
.lbg-chip.c2{right:6.5%;top:33%;animation:lbg-float 9s ease-in-out -2.8s infinite}
.lbg-chip.c3{left:9.5%;bottom:17%;animation:lbg-float 8s ease-in-out -4.6s infinite}
@keyframes lbg-float{0%,100%{transform:translateY(-9px) rotate(-.5deg)}50%{transform:translateY(10px) rotate(.5deg)}}
.lbg-pulse{width:7px;height:7px;border-radius:50%;background:#fbbf24;box-shadow:0 0 0 0 rgba(251,191,36,.55);animation:lbg-pulse 2.2s ease-out infinite;flex-shrink:0}
@keyframes lbg-pulse{0%{box-shadow:0 0 0 0 rgba(251,191,36,.55)}70%{box-shadow:0 0 0 9px rgba(251,191,36,0)}100%{box-shadow:0 0 0 0 rgba(251,191,36,0)}}

/* ---------- card ---------- */
.lbg-tilt{position:relative;transform-style:preserve-3d;will-change:transform;animation:lbg-cardin 1s cubic-bezier(.2,.75,.25,1) .12s backwards}
@keyframes lbg-cardin{from{opacity:0;transform:rotateX(9deg) translateY(30px) scale(.965)}to{opacity:1;transform:none}}
.lbg-glow{position:absolute;inset:-46px -34px;z-index:-1;pointer-events:none;filter:blur(52px);background:radial-gradient(60% 55% at 50% 44%, rgba(245,158,11,.36), rgba(245,158,11,0) 72%);animation:lbg-glowin 1.6s ease-out backwards}
@keyframes lbg-glowin{from{opacity:0}to{opacity:1}}
.lbg-card{position:relative;width:min(432px,100%);border-radius:26px;padding:36px 34px 28px;background:linear-gradient(160deg, rgba(23,18,11,.85), rgba(12,9,6,.88));-webkit-backdrop-filter:blur(20px) saturate(1.35);backdrop-filter:blur(20px) saturate(1.35);border:1px solid rgba(255,255,255,.14);box-shadow:0 44px 96px -32px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,255,255,.09);transform-style:preserve-3d;overflow:hidden}
.lbg-card::before{content:'';position:absolute;top:0;left:12%;right:12%;height:1px;background:linear-gradient(90deg,transparent,rgba(245,158,11,.85),transparent)}
.lbg-glare{position:absolute;inset:0;pointer-events:none;background:radial-gradient(340px 250px at var(--mx,68%) var(--my,16%), rgba(255,255,255,.13), transparent 64%)}

.lbg-brand{transform:translateZ(46px);display:flex;justify-content:center;margin-bottom:20px}
.lbg-kicker{transform:translateZ(40px);display:flex;align-items:center;justify-content:center;gap:12px;font-family:var(--font-mono),ui-monospace,monospace;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:rgba(245,158,11,.95)}
.lbg-kicker::before,.lbg-kicker::after{content:'';width:26px;height:1px;background:rgba(245,158,11,.55)}
.lbg-title{transform:translateZ(38px);margin-top:12px;text-align:center;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(38px,9vw,48px);line-height:.95;letter-spacing:.01em;text-transform:uppercase;color:#fff}
.lbg-title .lg-acc{color:var(--lb-lg-accent,#f59e0b)}
.lbg-sub{transform:translateZ(30px);margin-top:10px;text-align:center;font-size:13.5px;line-height:1.55;color:rgba(255,255,255,.62)}

/* fields */
.lbg-form{transform:translateZ(26px);margin-top:26px;display:flex;flex-direction:column;gap:15px}
.lbg-field label{display:block;font-family:var(--font-mono),ui-monospace,monospace;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.55);margin-bottom:7px}
.lbg-wrap{position:relative}
.lbg-wrap svg{position:absolute;left:15px;top:50%;width:16px;height:16px;transform:translateY(-50%);stroke:rgba(245,158,11,.85);stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
#lblogin .lbg-input{width:100%;height:48px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.055);padding:0 15px 0 44px;color:#fff;font-family:var(--font-body),system-ui,sans-serif;font-size:15px;transition:border-color .25s,box-shadow .25s,background-color .25s}
#lblogin .lbg-input::placeholder{color:rgba(255,255,255,.32)}
#lblogin .lbg-input:focus{outline:none;border-color:rgba(245,158,11,.75);box-shadow:0 0 0 4px rgba(245,158,11,.16);background:rgba(255,255,255,.085)}

/* CTA */
#lblogin .lbg-btn{position:relative;margin-top:9px;width:100%;height:52px;border-radius:16px;border:0;cursor:pointer;overflow:hidden;background:linear-gradient(180deg,#fbbf24,#f59e0b 55%,#d97706);color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-weight:600;font-size:12.5px;letter-spacing:.2em;text-transform:uppercase;box-shadow:0 16px 36px -12px rgba(245,158,11,.55), inset 0 1px 0 rgba(255,255,255,.4);transition:transform .25s,filter .25s,box-shadow .25s,opacity .25s}
#lblogin .lbg-btn::after{content:'';position:absolute;top:0;bottom:0;left:-70%;width:45%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-18deg);animation:lbg-shine 3.4s cubic-bezier(.4,0,.2,1) infinite}
@keyframes lbg-shine{0%{left:-70%}55%,100%{left:135%}}
#lblogin .lbg-btn:hover:not(:disabled){transform:translateY(-2px);filter:brightness(1.06);box-shadow:0 22px 46px -14px rgba(245,158,11,.68), inset 0 1px 0 rgba(255,255,255,.4)}
#lblogin .lbg-btn:active:not(:disabled){transform:translateY(0)}
#lblogin .lbg-btn:disabled{opacity:.78;cursor:default}
.lbg-btnin{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;gap:10px}
.lbg-btnin svg{width:15px;height:15px;transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lblogin .lbg-btn:hover:not(:disabled) .lbg-btnin svg{transform:translateX(4px)}

/* demo access */
.lbg-div{transform:translateZ(20px);display:flex;align-items:center;gap:14px;margin:22px 0 13px;font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.24em;text-transform:uppercase;color:rgba(255,255,255,.42)}
.lbg-div::before,.lbg-div::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.2),transparent)}
.lbg-demo{transform:translateZ(20px);display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
#lblogin .lbg-demo button{height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:rgba(255,255,255,.78);font-family:var(--font-mono),ui-monospace,monospace;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;cursor:pointer;transition:border-color .25s,color .25s,background-color .25s,transform .25s}
#lblogin .lbg-demo button:hover{border-color:rgba(245,158,11,.6);color:#fbbf24;background:rgba(245,158,11,.09);transform:translateY(-1px)}

/* carrier CTA */
#lblogin .lbg-carrier{transform:translateZ(20px);margin-top:15px;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:13px 16px;border-radius:14px;border:1px dashed rgba(245,158,11,.42);background:rgba(245,158,11,.07);color:rgba(255,255,255,.85);cursor:pointer;text-align:left;transition:background-color .25s,border-color .25s}
#lblogin .lbg-carrier:hover{background:rgba(245,158,11,.13);border-color:rgba(245,158,11,.75)}
.lbg-carrier svg{width:16px;height:16px;stroke:#fbbf24;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
.lbg-carrier .lbg-car-t{font-size:13.5px;font-weight:600;color:#fff}
.lbg-carrier .lbg-car-s{display:block;font-size:11.5px;color:rgba(255,255,255,.55);margin-top:1px}
.lbg-carrier .lbg-car-a{width:15px;height:15px;stroke:rgba(255,255,255,.6);transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lblogin .lbg-carrier:hover .lbg-car-a{transform:translateX(4px);stroke:#fbbf24}

/* entrance */
.lbg-ent{animation:lbg-in .8s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes lbg-in{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}

/* ---------- responsive ---------- */
@media (max-width:1160px){.lbg-chip{display:none}}
@media (max-width:560px){
  .lbg-head{padding:16px 16px}
  .lbg-card{padding:30px 22px 24px;border-radius:20px}
  .lbg-title{font-size:clamp(32px,10vw,40px)}
  .lbg-kicker{gap:9px;font-size:9px;letter-spacing:.2em}
  .lbg-kicker::before,.lbg-kicker::after{width:15px}
  .lbg-foot{justify-content:center;text-align:center}
}

@media (prefers-reduced-motion:reduce){
  #lblogin *{animation:none!important;transition:none!important}
}
`

const CHIP_STYLE = { animationDelay: '0.55s' } as const

export function LoginView() {
  const setUser = useAppStore((s) => s.setUser)
  const navigate = useAppStore((s) => s.navigate)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const stageRef = useRef<HTMLDivElement>(null)
  const tiltRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  // real 3D tilt — lerped toward the cursor, springy reset on leave
  useEffect(() => {
    const stage = stageRef.current
    const tilt = tiltRef.current
    if (!stage || !tilt) return
    // skip only on touch-only devices (hybrids keep tilt — mousemove implies a mouse)
    const touchOnly =
      window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (touchOnly || reduced) return

    let raf = 0
    const pos = { tx: 0, ty: 0, cx: 0, cy: 0, run: false }
    const tick = () => {
      pos.cx += (pos.tx - pos.cx) * 0.13
      pos.cy += (pos.ty - pos.cy) * 0.13
      tilt.style.transform = `rotateY(${(pos.cx * 9).toFixed(3)}deg) rotateX(${(-pos.cy * 7).toFixed(3)}deg)`
      tilt.style.setProperty('--mx', `${50 + pos.cx * 64}%`)
      tilt.style.setProperty('--my', `${50 + pos.cy * 64}%`)
      const v = videoRef.current
      if (v) v.style.transform = `scale(1.07) translate3d(${(pos.cx * -15).toFixed(1)}px, ${(pos.cy * -11).toFixed(1)}px, 0)`
      if (Math.abs(pos.tx - pos.cx) > 0.001 || Math.abs(pos.ty - pos.cy) > 0.001) {
        raf = requestAnimationFrame(tick)
      } else {
        pos.run = false
      }
    }
    const wake = () => {
      if (!pos.run) {
        pos.run = true
        raf = requestAnimationFrame(tick)
      }
    }
    const onMove = (e: MouseEvent) => {
      const r = tilt.getBoundingClientRect()
      pos.tx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width - 0.5))
      pos.ty = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height - 0.5))
      wake()
    }
    const onLeave = () => {
      pos.tx = 0
      pos.ty = 0
      wake()
    }
    stage.addEventListener('mousemove', onMove)
    stage.addEventListener('mouseleave', onLeave)
    return () => {
      stage.removeEventListener('mousemove', onMove)
      stage.removeEventListener('mouseleave', onLeave)
      cancelAnimationFrame(raf)
    }
  }, [])

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) videoRef.current?.pause()
  }, [])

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
    toast.info(`${acc.label} demo credentials filled`)
  }

  return (
    <div id="lblogin">
      <style dangerouslySetInnerHTML={{ __html: LG_CSS }} />

      {/* cinematic scene */}
      <video
        className="lbg-video"
        ref={videoRef}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster="/videos/login-poster.jpg"
        aria-hidden="true"
      >
        <source src="/videos/login-bg.mp4" type="video/mp4" />
        <source src="/videos/hero-day.mp4" type="video/mp4" />
      </video>
      <div className="lbg-shade" aria-hidden="true" />
      <div className="lbg-dots" aria-hidden="true" />
      <div className="lbg-orb o1" aria-hidden="true" />
      <div className="lbg-orb o2" aria-hidden="true" />

      {/* chrome */}
      <header className="lbg-head lbg-ent" style={{ animationDelay: '0.05s' }}>
        <LaneBookLogo height={34} tone="bright" animated />
        <button type="button" className="lbg-back" onClick={() => navigate('landing')}>
          <span aria-hidden="true">←</span> Back to site
        </button>
      </header>

      {/* stage */}
      <main className="lbg-stage" ref={stageRef} aria-label="Sign in to LaneBook">
        {/* floating ops telemetry (decorative) */}
        <div className="lbg-chip c1 lbg-ent" style={CHIP_STYLE} aria-hidden="true">
          <span className="lbg-pulse" />
          Live GPS · ping 23:41 UTC
        </div>
        <div className="lbg-chip c2 lbg-ent" style={CHIP_STYLE} aria-hidden="true">
          <FileCheck2 />
          POD signed · POD-2841
        </div>
        <div className="lbg-chip c3 lbg-ent" style={CHIP_STYLE} aria-hidden="true">
          <CircleDollarSign />
          Rate confirmed · $2,340
        </div>

        <div className="lbg-tilt" ref={tiltRef}>
          <div className="lbg-glow" aria-hidden="true" />
          <div className="lbg-card">
            <div className="lbg-glare" aria-hidden="true" />

            <div className="lbg-brand">
              <LaneBookLogo height={56} tone="bright" animated />
            </div>
            <p className="lbg-kicker">Lanebook · Operations portal</p>
            <h1 className="lbg-title">
              Welcome back<span className="lg-acc">.</span>
            </h1>
            <p className="lbg-sub">One secure console for customers, carriers and operations.</p>

            <form className="lbg-form" onSubmit={submit}>
              <div className="lbg-field">
                <label htmlFor="lg-email">Email</label>
                <div className="lbg-wrap">
                  <Mail aria-hidden="true" />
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
              </div>
              <div className="lbg-field">
                <label htmlFor="lg-password">Password</label>
                <div className="lbg-wrap">
                  <LockKeyhole aria-hidden="true" />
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

            <button type="button" className="lbg-carrier" onClick={() => navigate('apply-carrier')}>
              <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <Truck aria-hidden="true" />
                <span>
                  <span className="lbg-car-t">Haul with Lanebook</span>
                  <span className="lbg-car-s">Apply as a carrier — 3 minute onboarding</span>
                </span>
              </span>
              <ArrowRight className="lbg-car-a" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>

      {/* footer strip */}
      <footer className="lbg-foot lbg-ent" style={{ animationDelay: '0.4s' }}>
        <span>Encrypted session · All legs. One record.</span>
        <span>Lahore — Rotterdam — Santos</span>
      </footer>
    </div>
  )
}
