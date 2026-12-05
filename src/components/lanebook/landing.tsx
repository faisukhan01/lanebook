'use client'

/*
 * LaneBook landing page — scroll-driven brand experience.
 * Faithful reimplementation of the KV freight landing spec, rebranded for
 * LaneBook with the amber/orange palette (accent #f59e0b, deep #d97706/#b45309).
 *
 * Sections: dotted-globe hero -> horizon glow transition -> pinned stats ->
 * scrubbed-video services scene. One rAF loop drives everything.
 */

import { useEffect, useRef } from 'react'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { useAppStore } from '@/lib/store/app-store'

const VIDEO_1080 =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/409763c0-95f4-49d3-a601-dc564d55072b.mp4'
const VIDEO_720 =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/b3718419-7a0a-478d-bfb0-0ff8bef7f3f7.mp4'
const VIDEO_POSTER =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/2307e4bf-be39-42b4-b579-e168aeccabf0.jpg'
const PORT_PHOTO =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261116_131941_31d10ef7-4bff-4a6b-94a7-27e15c950f26.png&w=1200&q=85'

const ACCENT = '#f59e0b'
const ACCENT_RGB = '245,158,11'

const LB_CSS = `
#lb-root{
  --lb-accent:${ACCENT};
  --lb-accent-deep:#b45309;
  --lb-ink:#111111;
  --lb-muted:#5d6270;
  --lb-muted2:#6b6f78;
  --lb-giant:#e9e9e9;
  --lb-hair:#d9dbe0;
  --uc:1;--uv:1;--us:1;--u:1;
  --edge-px:0px;--scene-line:100vh;
  position:relative;background:#fff;color:var(--lb-ink);
  font-family:var(--font-archivo),system-ui,sans-serif;
  overflow-x:clip;
}
#lb-root *{box-sizing:border-box}
#lb-root a{color:inherit;text-decoration:none}
#lb-root button{background:none;border:0;font:inherit;color:inherit;cursor:pointer}
#lb-root :focus-visible{outline:2px solid var(--lb-accent);outline-offset:3px}
.lb-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
#lb-root.lb-js-anim .lb-ent{opacity:0}
#lb-root.lb-anim-done .lb-ent{opacity:1}

/* ---------- hero ---------- */
.lb-hwrap{position:relative}
.lb-hero{position:relative;z-index:1;height:100vh;height:100svh;background:#fff;overflow:hidden}
.lb-sticky .lb-hwrap{height:165vh}
.lb-sticky .lb-hero{position:fixed;top:0;left:0;right:0}
.lb-gwrap{position:absolute;inset:0}
.lb-gwrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.lb-hf{position:absolute;left:0;top:0;width:calc(1440*var(--uc)*1px);height:calc(900*var(--uc)*1px)}
.lb-logo{position:absolute;left:calc(40*var(--uc)*1px);top:calc(36*var(--uc)*1px);width:calc(132*var(--uc)*1px);display:block}
.lb-logo svg{display:block;width:100%;height:auto}
#lb-root .lb-vnav{position:absolute;left:calc(218*var(--uc)*1px);top:calc(77*var(--uc)*1px);list-style:none;display:flex;flex-direction:column}
#lb-root .lb-vnav a{display:block;padding:calc(6.1*var(--uc)*1px) 0;font-family:var(--font-jbmono),ui-monospace,monospace;font-weight:400;font-size:calc(max(13*var(--uc),11)*1px);line-height:1;letter-spacing:.09em;text-transform:uppercase;color:var(--lb-ink);transition:color .25s}
#lb-root .lb-vnav a:hover{color:var(--lb-accent)}
#lb-root .lb-portal{position:absolute;right:calc(40*var(--uc)*1px);top:calc(38*var(--uc)*1px);font-family:var(--font-jbmono),ui-monospace,monospace;font-weight:400;font-size:calc(max(12*var(--uc),11)*1px);letter-spacing:.09em;text-transform:uppercase;color:var(--lb-ink);padding:calc(6.1*var(--uc)*1px) 0;transition:color .25s}
#lb-root .lb-portal:hover{color:var(--lb-accent)}
.lb-copy{position:absolute;left:calc(218*var(--uc)*1px);top:calc(294*var(--uc)*1px);width:calc(560*var(--uc)*1px);will-change:transform,opacity}
.lb-overline{font-weight:700;font-size:calc(max(19.2*var(--uc),12)*1px);line-height:1;text-transform:uppercase;letter-spacing:-.005em;color:var(--lb-accent)}
.lb-hl{margin-top:calc(7*var(--uc)*1px);font-family:var(--font-anton),Impact,sans-serif;font-weight:400;font-size:calc(114.3*var(--uc)*1px);line-height:.953;letter-spacing:-.004em;text-transform:uppercase;color:var(--lb-ink)}
.lb-ln{display:block;white-space:nowrap;will-change:transform,clip-path}
.lb-lede{margin-top:calc(21*var(--uc)*1px);font-size:calc(max(18.2*var(--uc),13)*1px);line-height:1.45;color:var(--lb-muted);max-width:calc(max(418*var(--uc),250)*1px)}
.lb-btns{margin-top:calc(19*var(--uc)*1px);display:flex;flex-wrap:wrap;gap:calc(15*var(--uc)*1px)}
#lb-root .lb-pill{display:inline-flex;align-items:center;justify-content:center;height:calc(max(40*var(--uc),34)*1px);padding:0 calc(max(25*var(--uc),16)*1px);border-radius:999px;border:1.3px solid var(--lb-accent);font-family:var(--font-jbmono),ui-monospace,monospace;font-weight:400;font-size:calc(max(12*var(--uc),11)*1px);letter-spacing:.09em;text-transform:uppercase;transition:background-color .25s,color .25s,border-color .25s}
#lb-root .lb-pill.lb-fill{background:var(--lb-accent);color:#fff}
#lb-root .lb-pill.lb-fill:hover{background:var(--lb-accent-deep);border-color:var(--lb-accent-deep)}
#lb-root .lb-pill.lb-ghost{background:transparent;color:var(--lb-accent)}
#lb-root .lb-pill.lb-ghost:hover{background:var(--lb-accent);color:#fff}

/* ---------- horizon glow ---------- */
.lb-hz{position:fixed;inset:0;z-index:2;pointer-events:none;display:none}
.lb-hzg{position:absolute;left:0;top:0;will-change:transform}

/* ---------- footer ---------- */
.lb-foot{position:relative;z-index:5;background:#0b0a08;color:#fff;overflow:hidden}
.lb-foot::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent 0,rgba(245,158,11,.6) 50%,transparent 100%)}
.lb-fwrap{position:relative;max-width:1440px;margin:0 auto;padding:88px 40px 0;display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:56px}
.lb-fbrand .lblg{margin-bottom:26px}
.lb-ftag{max-width:360px;font-size:14.5px;line-height:1.6;color:rgba(255,255,255,.62)}
.lb-fmono{margin-top:18px;font-family:var(--font-jbmono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.14em;color:rgba(245,158,11,.85)}
.lb-fcta{margin-top:26px;display:flex;flex-wrap:wrap;gap:12px}
#lb-root .lb-foot .lb-pill.lb-ghost:hover{color:#0b0a08}
.lb-fh{font-family:var(--font-jbmono),ui-monospace,monospace;font-size:11px;font-weight:400;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.38)}
.lb-fl{list-style:none;margin-top:20px;display:flex;flex-direction:column;gap:13px}
#lb-root .lb-fl a,#lb-root .lb-fl button{font-family:var(--font-archivo),system-ui,sans-serif;font-size:14px;color:rgba(255,255,255,.66);transition:color .25s;text-align:left;padding:0}
#lb-root .lb-fl a:hover,#lb-root .lb-fl button:hover{color:var(--lb-accent)}
.lb-fgiant{margin:84px auto 0;text-align:center;font-family:var(--font-anton),Impact,sans-serif;font-size:min(16.5vw,236px);line-height:.8;letter-spacing:.015em;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1px rgba(255,255,255,.1);user-select:none;pointer-events:none}
.lb-fbar{max-width:1440px;margin:30px auto 0;padding:22px 40px calc(26px + env(safe-area-inset-bottom,0px));display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;border-top:1px solid rgba(255,255,255,.08)}
.lb-fbar span{font-family:var(--font-jbmono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.42)}
@media (max-width:980px){
  .lb-fwrap{grid-template-columns:1fr 1fr;gap:44px;padding:64px 22px 0}
  .lb-fbrand{grid-column:1/-1}
  .lb-fgiant{margin-top:56px}
}
@media (max-width:560px){
  .lb-fwrap{grid-template-columns:1fr;gap:36px}
  .lb-fbar{flex-direction:column;align-items:flex-start;gap:8px}
  .lb-fgiant{font-size:14.5vw}
}

/* ---------- stats ---------- */
.lb-stats{position:relative;z-index:3}
.lb-pin{position:sticky;top:min(0px,calc(100vh - 900*var(--us)*1px));height:calc(900*var(--us)*1px);z-index:1}
.lb-ph{position:absolute;left:calc(64*var(--us)*1px);top:calc(93*var(--us)*1px);width:calc(440*var(--us)*1px);height:calc(236*var(--us)*1px);overflow:hidden;background:#1d3b44}
.lb-ph i{position:absolute;inset:0;background:#1d3b44 url('${PORT_PHOTO}') 50% 50%/cover no-repeat;will-change:transform}
.lb-big{position:absolute;left:calc(64*var(--us)*1px);top:calc(383*var(--us)*1px);font-family:var(--font-anton),Impact,sans-serif;font-weight:400;font-size:calc(105*var(--us)*1px);line-height:1;letter-spacing:.02em;text-transform:uppercase;color:var(--lb-ink)}
.lb-big .lb-ln2{display:block;white-space:nowrap}
.lb-col{position:relative;margin-top:calc(-900*var(--us)*1px);height:calc(1341*var(--us)*1px)}
.lb-intro{position:absolute;left:calc(594*var(--us)*1px);top:calc(117*var(--us)*1px);width:calc(440*var(--us)*1px);font-size:calc(max(17.9*var(--us),12.5)*1px);line-height:1.36;color:var(--lb-muted2)}
.lb-intro p+p{margin-top:calc(24*var(--us)*1px)}
.lb-links{margin-top:calc(22*var(--us)*1px);display:flex;gap:calc(26*var(--us)*1px)}
.lb-links a{color:var(--lb-ink);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.28em;transition:color .25s}
.lb-links a:hover{color:var(--lb-accent)}
.lb-nums{position:absolute;left:calc(993*var(--us)*1px);top:calc(371*var(--us)*1px);width:calc(384*var(--us)*1px);list-style:none}
.lb-nums li{position:relative;height:calc(166*var(--us)*1px)}
.lb-nums li::before{content:'';position:absolute;top:calc(-16*var(--us)*1px);left:0;right:0;height:1px;background:var(--lb-hair);transform:scaleX(var(--lb-hl,1));transform-origin:left}
.lb-n{font-family:var(--font-anton),Impact,sans-serif;font-weight:400;font-size:calc(82*var(--us)*1px);line-height:1;color:var(--lb-accent);white-space:nowrap;font-variant-numeric:tabular-nums;will-change:transform,clip-path}
.lb-c{margin-top:calc(6*var(--us)*1px);font-size:calc(max(17*var(--us),11.5)*1px);color:var(--lb-muted2)}
.lb-hair-run{transition:--lb-hl .9s cubic-bezier(.7,0,.2,1) .06s}

/* ---------- services ---------- */
.lb-track{position:relative;z-index:4;background:#fff}
.lb-scene{position:sticky;top:0;height:100vh;height:100lvh;overflow:hidden;background:linear-gradient(#fff 0,#fff var(--scene-line),#111 var(--scene-line),#111 100%)}
.lb-scene video{position:absolute;display:block;max-width:none}
.lb-letters{position:absolute;left:0;white-space:nowrap;text-transform:uppercase;font-family:var(--font-anton),Impact,sans-serif;font-weight:400;font-size:calc(330*var(--u)*1px);line-height:.8;color:var(--lb-giant);mix-blend-mode:darken;will-change:transform}
.lb-readout{position:absolute;left:calc(26*var(--u)*1px);top:calc(52*var(--u)*1px);font-family:var(--font-jbmono),ui-monospace,monospace;font-weight:400;font-size:calc(10.5*var(--u)*1px);letter-spacing:.06em;color:var(--lb-ink);opacity:0;transition:opacity .5s}
#lb-root.lb-ph1 .lb-readout{opacity:1}
.lb-band{position:absolute;left:0;right:0;top:var(--edge-px);bottom:0;color:#fff}
.lb-strip{position:absolute;left:0;top:calc(76*var(--u)*1px);display:flex;gap:calc(120*var(--u)*1px);will-change:transform}
.lb-lead{display:flex;gap:calc(64*var(--u)*1px);flex-shrink:0}
.lb-sh{font-family:var(--font-anton),Impact,sans-serif;font-weight:400;font-size:calc(64*var(--u)*1px);line-height:.98;text-transform:uppercase;white-space:nowrap;color:#fff}
.lb-sh .lb-accent{color:var(--lb-accent)}
.lb-leadp{width:calc(250*var(--u)*1px);font-size:calc(12*var(--u)*1px);line-height:1.5;color:rgba(255,255,255,.62);flex-shrink:0}
.lb-leadp p+p{margin-top:1em}
.lb-card{width:calc(270*var(--u)*1px);padding:0 calc(30*var(--u)*1px);border-left:1px solid rgba(255,255,255,.12);flex-shrink:0}
.lb-card.lb-first{border-left:0;padding-left:0}
.lb-card svg{width:calc(38*var(--u)*1px);height:calc(38*var(--u)*1px);stroke:#fff;stroke-width:1.4;fill:none;stroke-linecap:round;stroke-linejoin:round}
.lb-card h3{margin-top:calc(22*var(--u)*1px);font-family:var(--font-anton),Impact,sans-serif;font-weight:400;font-size:calc(26*var(--u)*1px);line-height:1.05;text-transform:uppercase;color:#fff}
.lb-card p{margin-top:calc(14*var(--u)*1px);font-size:calc(12.4*var(--u)*1px);line-height:1.5;color:#fff}
.lb-clip{-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important}
.lb-opill{position:absolute;left:50%;bottom:calc(36*var(--u)*1px);transform:translateX(-50%);border:1px solid rgba(255,255,255,.7);border-radius:999px;padding:calc(11*var(--u)*1px) calc(22*var(--u)*1px);font-weight:500;font-size:calc(10*var(--u)*1px);letter-spacing:.1em;text-transform:uppercase;color:#fff;opacity:0;translate:0 24px;transition:opacity .6s cubic-bezier(.2,.7,.2,1),translate .6s cubic-bezier(.2,.7,.2,1)}
#lb-root.lb-ph1 .lb-opill{opacity:1;translate:0 0}

/* ---------- portrait phones / portrait tablets ---------- */
.lb-port .lb-hero{height:auto;min-height:100svh;display:flex;flex-direction:column}
.lb-port .lb-hf{position:static;order:1;width:auto;height:auto;padding:20px 22px 0}
.lb-port .lb-logo{position:static;width:104px}
#lb-root.lb-port .lb-vnav{left:auto;right:22px;top:24px;flex-direction:row;gap:14px}
#lb-root.lb-port .lb-vnav a{font-size:12px;padding:4px 0}
#lb-root.lb-port .lb-portal{right:22px;top:56px;font-size:12px;padding:4px 0}
.lb-port .lb-copy{position:static;width:auto;margin-top:clamp(44px,9vh,96px)}
.lb-port .lb-overline{font-size:14px}
.lb-port .lb-hl{margin-top:12px;font-size:min(23vw,150px)}
.lb-port .lb-lede{margin-top:20px;font-size:15px;max-width:420px}
.lb-port .lb-btns{margin-top:20px;gap:10px}
.lb-port .lb-pill{height:40px;padding:0 20px;font-size:11px;border-width:1.3px}
.lb-port .lb-gwrap{position:relative;order:2;inset:auto;height:98vw;mask-image:linear-gradient(#000 72%,transparent);-webkit-mask-image:linear-gradient(#000 72%,transparent)}

.lb-port .lb-stats{display:flex;flex-direction:column;padding:56px 22px 72px}
.lb-port .lb-pin,.lb-port .lb-col{display:contents}
.lb-port .lb-ph,.lb-land .lb-ph{position:relative;order:1;left:auto;top:auto;inset:auto;width:100%;max-width:620px;height:auto;aspect-ratio:440/236}
.lb-port .lb-intro{position:static;order:2;width:auto;max-width:520px;margin-top:28px;font-size:15px}
.lb-port .lb-intro p+p{margin-top:16px}
.lb-port .lb-links{margin-top:22px;gap:26px}
.lb-port .lb-big{position:static;order:3;margin-top:48px;font-size:min(15.5vw,120px)}
.lb-port .lb-nums{position:static;order:4;width:auto;margin-top:44px}
.lb-port .lb-nums li{height:auto;padding:18px 0}
.lb-port .lb-nums li::before{top:0}
.lb-port .lb-n{font-size:min(19vw,100px)}
.lb-port .lb-c{font-size:14px;margin-top:6px}

/* ---------- short landscape phones ---------- */
.lb-land .lb-hero{height:auto}
.lb-land .lb-hf{position:absolute;left:0;top:0}

/* ---------- services phone / landscape framing ---------- */
.lb-hp .lb-strip{top:calc(44*var(--u)*1px);gap:calc(56*var(--u)*1px);padding-left:22px}
.lb-hp .lb-lead{flex-direction:column;gap:calc(24*var(--u)*1px)}
.lb-hp .lb-sh{font-size:calc(46*var(--u)*1px)}
.lb-hp .lb-leadp{width:calc(300*var(--u)*1px);font-size:calc(13*var(--u)*1px)}
.lb-hp .lb-card{width:calc(250*var(--u)*1px)}
.lb-hp .lb-card p{font-size:calc(13*var(--u)*1px)}
.lb-hp .lb-readout{left:20px;top:22px;font-size:11px}
.lb-land .lb-strip{top:calc(14*var(--u)*1px);gap:calc(48*var(--u)*1px)}
.lb-land .lb-lead{flex-direction:row;gap:calc(28*var(--u)*1px)}
.lb-land .lb-sh{font-size:calc(34*var(--u)*1px)}
.lb-land .lb-leadp{width:calc(230*var(--u)*1px);font-size:calc(max(12*var(--u),10)*1px)}
.lb-land .lb-card{width:calc(240*var(--u)*1px)}
.lb-land .lb-card svg{width:calc(30*var(--u)*1px);height:calc(30*var(--u)*1px)}
.lb-land .lb-card h3{font-size:calc(22*var(--u)*1px);margin-top:calc(12*var(--u)*1px)}
.lb-land .lb-card p{font-size:calc(max(12*var(--u),10)*1px)}
.lb-land .lb-opill{bottom:calc(12*var(--u)*1px)}
`

// --- service card icons (stroke line icons) ---
const ICONS: Record<string, React.ReactNode> = {
  quote: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" />
    </>
  ),
  tender: (
    <>
      <path d="M14 3.5H6.5A1.5 1.5 0 0 0 5 5v14a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5L14 3.5Z" />
      <path d="M14 3.5V8.5H19" />
      <path d="M8.5 13.5l2.2 2.2 4.8-4.8" />
    </>
  ),
  gps: (
    <>
      <circle cx="12" cy="10" r="3" />
      <path d="M12 2.5a7.5 7.5 0 0 1 7.5 7.5c0 5-7.5 11.5-7.5 11.5S4.5 15 4.5 10A7.5 7.5 0 0 1 12 2.5Z" />
    </>
  ),
  pod: (
    <>
      <rect x="4" y="4" width="16" height="13" rx="1.5" />
      <path d="M4 9.5h16M9.5 9.5V17" />
      <path d="M9 20.5h11" />
    </>
  ),
  ai: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="1.5" />
      <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5M5 5l2.5 2.5M19 5l-2.5 2.5M5 19l2.5-2.5M19 19l-2.5-2.5" />
    </>
  ),
}

const CARDS = [
  {
    icon: 'quote',
    title: ['QUOTE', 'AND BOOK'],
    body: 'Instant lane quotes, customer bookings and a full audit trail of every step from request to dispatch.',
  },
  {
    icon: 'tender',
    title: ['CARRIER', 'TENDERING'],
    body: 'Send rate confirmations, capture acceptances and lock the carrier to the load without emails or phone tag.',
  },
  {
    icon: 'gps',
    title: ['LIVE', 'GPS TRACKING'],
    body: 'Signed carrier pings flow in through webhooks, so customers watch every leg as it happens.',
  },
  {
    icon: 'pod',
    title: ['DOCUMENTS', 'AND POD'],
    body: 'Bills of lading and signed proof of delivery attach straight to the shipment record, ready for billing.',
  },
  {
    icon: 'ai',
    title: ['AI', 'DOCUMENT DATA'],
    body: 'Shipment data is extracted from uploaded paperwork automatically, cutting rekeying to zero.',
  },
]

const STATS = [
  { zero: '0+', target: 2500, caption: 'Shipments per month', fmt: 'int-plus' },
  { zero: '0.0%', target: 98.2, caption: 'On-time delivery rate', fmt: 'pct' },
  { zero: '0+', target: 8, caption: 'Years in operation', fmt: 'int-plus' },
  { zero: '0+', target: 60, caption: 'Countries on our network', fmt: 'int-plus' },
  { zero: '24/7', target: 0, caption: 'Live shipment tracking', fmt: 'static' },
]

// --- globe data ---
const CITIES = [
  { name: 'ROTTERDAM', lat: 51.92, lon: 4.48 },
  { name: 'LAGOS', lat: 6.45, lon: 3.39 },
  { name: 'SANTOS', lat: -23.96, lon: -46.33 },
]
const ARCS: [number, number][] = [
  [0, 2],
  [0, 1],
  [1, 2],
]
const ARC_N = 57

function toVec(latDeg: number, lonDeg: number): [number, number, number] {
  const la = (latDeg * Math.PI) / 180
  const lo = (lonDeg * Math.PI) / 180
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]
}

function buildArcs(): { pts: [number, number, number][]; lifts: number[] }[] {
  return ARCS.map(([a, b]) => {
    const A = toVec(CITIES[a].lat, CITIES[a].lon)
    const B = toVec(CITIES[b].lat, CITIES[b].lon)
    const dot = Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))
    const omega = Math.acos(dot)
    const sinO = Math.sin(omega)
    const h = 0.07 + (0.42 * omega) / Math.PI
    const pts: [number, number, number][] = []
    const lifts: number[] = []
    for (let i = 0; i < ARC_N; i++) {
      const t = i / (ARC_N - 1)
      const k1 = Math.sin((1 - t) * omega) / (sinO || 1)
      const k2 = Math.sin(t * omega) / (sinO || 1)
      const lift = 1 + h * Math.sin(Math.PI * t)
      pts.push([
        k1 * A[0] + k2 * B[0],
        k1 * A[1] + k2 * B[1],
        k1 * A[2] + k2 * B[2],
      ])
      lifts.push(lift)
    }
    return { pts, lifts }
  })
}

let hlRegistered = false
function registerHl() {
  if (hlRegistered) return
  const cssApi = typeof window !== 'undefined' ? (window as unknown as { CSS?: { registerProperty?: (d: unknown) => void } }).CSS : undefined
  if (!cssApi || typeof cssApi.registerProperty !== 'function') return
  try {
    cssApi.registerProperty({
      name: '--lb-hl',
      syntax: '<number>',
      inherits: true,
      initialValue: '1',
    })
    hlRegistered = true
  } catch {
    /* already registered */
  }
}

function easeInOutQuad(x: number): number {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

declare global {
  interface Window {
    __recTime?: (video: HTMLVideoElement, t: number) => number
  }
}

export function LandingPage() {
  const navigate = useAppStore((s) => s.navigate)
  const enterPortal = () => navigate('login')
  const openCarrier = () => navigate('apply-carrier')

  const rootRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const gwrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hfRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLAnchorElement>(null)
  const navRef = useRef<HTMLUListElement>(null)
  const portalRef = useRef<HTMLButtonElement>(null)
  const copyRef = useRef<HTMLDivElement>(null)
  const hlLinesRef = useRef<HTMLSpanElement[]>([])
  const hzRef = useRef<HTMLDivElement>(null)
  const hzgRef = useRef<HTMLDivElement>(null)
  const phRef = useRef<HTMLDivElement>(null)
  const phImgRef = useRef<HTMLElement>(null)
  const bigLinesRef = useRef<HTMLSpanElement[]>([])
  const introRef = useRef<HTMLDivElement>(null)
  const liRefs = useRef<HTMLLIElement[]>([])
  const nRefs = useRef<HTMLDivElement[]>([])
  const trackRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const lettersRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<HTMLDivElement[]>([])
  const pillRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    const root = rootRef.current!
    const wrap = wrapRef.current!
    const hero = heroRef.current!
    const gwrap = gwrapRef.current!
    const canvas = canvasRef.current!
    const hf = hfRef.current!
    const hz = hzRef.current!
    const hzg = hzgRef.current!
    const ph = phRef.current!
    const phImg = phImgRef.current!
    const intro = introRef.current!
    const track = trackRef.current!
    const scene = sceneRef.current!
    const video = videoRef.current!
    const letters = lettersRef.current!
    const readout = readoutRef.current!
    const strip = stripRef.current!
    const pill = pillRef.current!

    registerHl()

    const ctx = canvas.getContext('2d')!
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rec = new URLSearchParams(window.location.search).get('rec') === '1'

    // ---------- globe data ----------
    let dots: Float32Array | null = null
    let dotsCount = 0
    fetch('/landdots.json')
      .then((r) => r.json())
      .then((arr: number[]) => {
        dotsCount = arr.length / 2
        dots = new Float32Array(dotsCount * 3)
        for (let i = 0; i < dotsCount; i++) {
          const v = toVec(arr[i * 2 + 1] / 10, arr[i * 2] / 10)
          dots[i * 3] = v[0]
          dots[i * 3 + 1] = v[1]
          dots[i * 3 + 2] = v[2]
        }
      })
      .catch(() => {})
    const arcs = buildArcs()
    const cityVecs = CITIES.map((c) => toVec(c.lat, c.lon))

    // ---------- state ----------
    const st = {
      vw: 0,
      vh: 0,
      uc: 1,
      uv: 1,
      us: 1,
      u: 1,
      port: false,
      land: false,
      hp: false,
      sticky: false,
      wrapperH: 0,
      heroH: 0,
      trackTop: 0,
      trackH: 0,
      stripW: 0,
      lettersW: 0,
      dur: 4.04,
      cur: 0,
      lastScroll: 0,
      lastT: 0,
      speed: 0,
      recSpeed: 0,
    }
    let raf = 0
    let failsafe = 0
    const t0 = performance.now()
    let disposeVideoListener: (() => void) | null = null

    // last-written values (avoid redundant style writes each frame)
    let lastGlowY = -999999
    let lastGlowO = -1
    let hzVisible = false
    let lastK = -1
    let lastSpd = -1

    // card sweep caches (no per-frame DOM reads)
    const cardTexts: HTMLElement[][] = cardRefs.current.map((c) =>
      Array.from(c.querySelectorAll<HTMLElement>('h3, p')),
    )
    let cardOffsets: number[] = []
    let cardWidths: number[] = []
    let cardPct: number[] = []

    // ---------- layout ----------
    function applyModeClasses() {
      root.classList.toggle('lb-port', st.port)
      root.classList.toggle('lb-land', st.land)
      root.classList.toggle('lb-hp', st.hp)
      root.classList.toggle('lb-sticky', st.sticky)
    }

    function computeUnits() {
      const de = document.documentElement
      st.vw = de.clientWidth
      st.vh = de.clientHeight
      const w = st.vw
      const h = st.vh
      st.port = w <= h
      st.land = !st.port && h < 500
      st.hp = st.port || st.land || w < 768
      st.sticky = !st.port && !st.land

      const short = h < 520
      st.uc = short
        ? Math.min(w / 1440, Math.max(h / 900, 0.6))
        : Math.min(w / 1440, h / 900)
      st.us = w / 1440
      st.u = st.land ? h / 430 : st.hp ? Math.min(w / 430, 1.4) : Math.min(w / 1440, h / 960)

      applyModeClasses()
      const rs = root.style
      rs.setProperty('--uc', String(st.uc))
      rs.setProperty('--us', String(st.us))
      rs.setProperty('--u', String(st.u))

      // hero height / frame
      const copy = copyRef.current!
      if (st.sticky) {
        wrap.style.height = ''
        hero.style.height = ''
        st.heroH = hero.clientHeight
      } else if (st.land) {
        // hero grows to fit the copy
        st.heroH = Math.max(st.vh, 900 * st.uc, 294 * st.uc + copy.offsetHeight + 28)
        hero.style.height = `${st.heroH}px`
      } else {
        hero.style.height = ''
        st.heroH = hero.offsetHeight
      }
      if (!st.port) hf.style.top = `${Math.max(0, (st.heroH - 900 * st.uc) / 2)}px`
      else hf.style.top = ''

      // wrapper reserves glow travel
      if (!st.sticky) {
        wrap.style.height = `${Math.max(st.heroH + 0.62 * st.vh, st.vh)}px`
      }
      st.wrapperH = wrap.offsetHeight

      // globe unit
      st.uv = st.port ? (1.25 * st.vw) / 800 : Math.max(st.vw / 1440, st.heroH / 900)
      rs.setProperty('--uv', String(st.uv))

      // canvas size
      const cw = st.port ? gwrap.clientWidth : hero.clientWidth
      const ch = st.port ? gwrap.clientHeight : hero.clientHeight
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.round(cw * dpr)
      canvas.height = Math.round(ch * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      measureServices()
    }

    function measureServices() {
      st.stripW = strip.scrollWidth
      st.lettersW = letters.offsetWidth
      st.trackTop = track.getBoundingClientRect().top + window.scrollY
      const B = ((st.stripW + 0.45 * st.vw) / st.vw) * 1.1
      st.trackH = (1 + 2.4 + B) * st.vh
      track.style.height = `${st.trackH}px`
      measureCards()
      sizeGlow()
      // start parked off-screen right (matches r = 0 state)
      strip.style.transform = 'translate3d(100vw,0,0)'
      letters.style.transform = 'translate3d(100vw,0,0)'
      sizeVideo()
    }

    function measureCards() {
      cardOffsets = cardRefs.current.map((c) => c.offsetLeft)
      cardWidths = cardRefs.current.map((c) => c.offsetWidth)
      cardPct = cardRefs.current.map(() => -999)
    }

    // horizon glow: static gradient painted once, moved with transform only
    function sizeGlow() {
      const Rx = Math.max(0.75 * st.vw, 0.9 * st.vh)
      const Ry = 0.72 * st.vh
      hzg.style.width = `${3.3 * Rx}px`
      hzg.style.height = `${3.3 * Ry}px`
      hzg.style.left = `${st.vw / 2 - 1.65 * Rx}px`
      hzg.style.background = `radial-gradient(${Rx}px ${Ry}px at 50% 50%, rgba(255,255,255,0) 0px, rgba(255,237,213,0) ${0.985 * Rx}px, rgba(255,216,155,.6) ${Rx}px, #fed7aa ${1.06 * Rx}px, #fdba74 ${1.14 * Rx}px, ${ACCENT} ${1.236 * Rx}px, #fdba74 ${1.32 * Rx}px, #fed7aa ${1.42 * Rx}px, #ffedd5 ${1.53 * Rx}px, #ffffff ${1.65 * Rx}px)`
      lastGlowY = -999999
    }

    let videoSrc: '720' | '1080' | null = null
    function sizeVideo() {
      const wantSrc: '720' | '1080' = st.vw <= 900 ? '720' : '1080'
      if (videoSrc !== wantSrc) {
        videoSrc = wantSrc
        video.src = wantSrc === '720' ? VIDEO_720 : VIDEO_1080
        video.load()
        if (st.cur > 0) video.currentTime = st.cur
      }
      if (st.hp) {
        const w = 1.55 * st.vw
        const hgt = (w * 1080) / 1920
        video.style.width = `${w}px`
        video.style.height = `${hgt}px`
        video.style.left = `${0.4 * st.vw - 0.4 * w}px`
        video.style.top = `${0.36 * st.vh - 0.448 * hgt}px`
        scene.style.setProperty('--scene-line', `${0.36 * st.vh - 0.448 * hgt + 0.9 * hgt}px`)
        // the in-video band edge lands at 36% of the screen height
        root.style.setProperty('--edge-px', `${0.36 * st.vh}px`)
      } else {
        const s = Math.max(st.vw / 1920, st.vh / 1080)
        const w = 1920 * s
        const hgt = 1080 * s
        video.style.width = `${w}px`
        video.style.height = `${hgt}px`
        video.style.left = `${(st.vw - w) / 2}px`
        video.style.top = `${(st.vh - hgt) / 2}px`
        scene.style.setProperty('--scene-line', `${(st.vh - hgt) / 2 + 0.9 * hgt}px`)
        root.style.setProperty('--edge-px', `${(st.vh - hgt) / 2 + 0.448 * hgt}px`)
      }
    }

    // ---------- entrance ----------
    const glitchKeyframes: Keyframe[] = [
      {
        opacity: 0,
        clipPath: 'inset(0 100% 0 0)',
        transform: 'translateX(-.05em)',
        textShadow: `-.12em 0 0 rgba(${ACCENT_RGB},.8), .07em 0 0 rgba(17,17,17,.25)`,
      },
      {
        opacity: 1,
        clipPath: 'inset(0 38% 0 0)',
        transform: 'translateX(.035em)',
        textShadow: `.09em 0 0 rgba(${ACCENT_RGB},.65), -.05em 0 0 rgba(17,17,17,.3)`,
      },
      {
        opacity: 0.8,
        clipPath: 'inset(0 0 0 0)',
        transform: 'translateX(-.018em)',
        textShadow: `-.045em 0 0 rgba(${ACCENT_RGB},.55), .025em 0 0 rgba(17,17,17,.2)`,
      },
      {
        opacity: 1,
        clipPath: 'inset(0 0 0 0)',
        transform: 'translateX(.008em)',
        textShadow: `.015em 0 0 rgba(${ACCENT_RGB},.35)`,
      },
      { opacity: 1, clipPath: 'inset(0 0 0 0)', transform: 'none', textShadow: 'none' },
    ]

    function glitch(el: Element, delay: number) {
      const a = el.animate(glitchKeyframes, {
        duration: 900,
        delay,
        easing: 'steps(14, end)',
        fill: 'backwards',
      })
      a.onfinish = () => el.classList.remove('lb-ent')
    }
    function fadeUp(el: Element, dy: number, delay: number, dur = 700) {
      const a = el.animate(
        [
          { opacity: 0, transform: `translateY(${dy}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: dur, delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      )
      a.onfinish = () => el.classList.remove('lb-ent')
    }

    const hlLines = hlLinesRef.current
    const bigLines = bigLinesRef.current

    if (reduced) {
      root.classList.add('lb-anim-done')
      root.querySelectorAll('.lb-ent').forEach((el) => el.classList.remove('lb-ent'))
    } else {
      root.classList.add('lb-js-anim')
      fadeUp(logoRef.current!, 8, 0)
      const navLinks = navRef.current!.querySelectorAll('a')
      navLinks.forEach((a, i) => fadeUp(a, 8, 70 + i * 70))
      fadeUp(portalRef.current!, 8, 140)
      fadeUp(root.querySelector('.lb-overline')!, 10, 150)
      hlLines.forEach((ln, i) => glitch(ln, 260 + i * 130))
      fadeUp(root.querySelector('.lb-lede')!, 14, 900)
      fadeUp(root.querySelector('.lb-btns')!, 14, 1040)
      failsafe = window.setTimeout(() => root.classList.add('lb-anim-done'), 4000)
    }
    const entranceDoneAt = t0 + 1420

    // ---------- stats reveals ----------
    let counted = STATS.map(() => false)
    function runCount(i: number) {
      if (counted[i]) return
      counted[i] = true
      const s = STATS[i]
      if (s.fmt === 'static') return
      const el = nRefs.current[i]
      const t0c = performance.now()
      function tick(now: number) {
        const p = Math.min(1, (now - t0c) / 1600)
        const k = 1 - Math.pow(1 - p, 3)
        const v = k * s.target
        if (s.fmt === 'pct') el.textContent = `${v.toFixed(1)}%`
        else {
          const n = Math.round(v)
          el.textContent =
            n >= 1000 ? `${Math.floor(n / 1000)}\u2009${String(n % 1000).padStart(3, '0')}+` : `${n}+`
        }
        if (p < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue
          const el = en.target
          io.unobserve(el)
          const idx = liRefs.current.indexOf(el as HTMLLIElement)
          if (el === ph) {
            if (!reduced) {
              ph.animate(
                [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
                { duration: 1100, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' },
              )
              phImg.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], {
                duration: 1600,
                easing: 'cubic-bezier(.2,.7,.2,1)',
                fill: 'backwards',
              })
              fadeUp(intro, 14, 250, 900)
            } else {
              intro.classList.remove('lb-ent')
            }
            ph.classList.remove('lb-ent')
          } else if (el === intro) {
            if (reduced) intro.classList.remove('lb-ent')
          } else if (bigLines.includes(el as HTMLSpanElement)) {
            if (!reduced) glitch(el, 0)
            else el.classList.remove('lb-ent')
          } else if (idx >= 0) {
            const li = el as HTMLLIElement
            const n = nRefs.current[idx]
            if (!reduced) {
              li.animate(
                [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
                { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
              )
              glitch(n, 60)
              li.classList.add('lb-hair-run')
              requestAnimationFrame(() => li.style.setProperty('--lb-hl', '1'))
            } else {
              n.classList.remove('lb-ent')
              li.style.setProperty('--lb-hl', '1')
            }
            runCount(idx)
          }
        }
      },
      { threshold: 0, rootMargin: '0px 0px -15% 0px' },
    )
    io.observe(ph)
    io.observe(intro)
    bigLines.forEach((l) => io.observe(l))
    liRefs.current.forEach((li) => io.observe(li))

    // footer reveals
    const fents = Array.from(root.querySelectorAll<HTMLElement>('.lb-fent'))
    let ioF: IntersectionObserver | null = null
    if (fents.length) {
      ioF = new IntersectionObserver(
        (entries) => {
          for (const en of entries) {
            if (!en.isIntersecting) continue
            const el = en.target
            ioF!.unobserve(el)
            if (reduced) {
              el.classList.remove('lb-ent', 'lb-fent')
            } else {
              const idx = fents.indexOf(el as HTMLElement)
              fadeUp(el, 18, Math.min(idx * 70, 420), 800)
            }
          }
        },
        { threshold: 0.1, rootMargin: '0px 0px -8% 0px' },
      )
      fents.forEach((el) => ioF!.observe(el))
    }

    // ---------- globe drawing ----------
    const TILT = (9 * Math.PI) / 180
    function drawGlobe(now: number, scrollDim: number) {
      const introA = reduced ? 1 : 1 - Math.pow(1 - clamp01((now - t0) / 1100), 3)
      canvas.style.opacity = String(scrollDim)
      if (!dots || introA <= 0.001 || scrollDim <= 0.001) return

      const w = st.port ? gwrap.clientWidth : hero.clientWidth
      const hgt = st.port ? gwrap.clientHeight : hero.clientHeight
      const up = st.uv
      const ox = st.port ? st.vw - 1440 * up : st.vw - 1440 * up
      const oy = st.port ? 16 - 130 * up : Math.min(0, (st.heroH - 900 * up) / 2)
      const cx = ox + 1166 * up
      const cy = oy + 530 * up
      const R = 400 * up
      if (cx - R > w || cy - R > hgt) return

      const t = (now - t0) / 1000
      const viewLon = reduced ? -10 : -10 - t * 2.4
      const lam = (viewLon * Math.PI) / 180
      const cl = Math.cos(lam)
      const sl = Math.sin(lam)
      const ct = Math.cos(TILT)
      const stl = Math.sin(TILT)

      ctx.clearRect(0, 0, w, hgt)
      ctx.save()
      ctx.globalAlpha = introA

      // haze + rim glow
      const haze = ctx.createRadialGradient(cx - 0.05 * R, cy + 0.08 * R, 0.9 * R, cx - 0.05 * R, cy + 0.08 * R, 1.5 * R)
      haze.addColorStop(0, `rgba(${ACCENT_RGB},.55)`)
      haze.addColorStop(0.12, 'rgba(253,186,116,.32)')
      haze.addColorStop(0.4, 'rgba(254,215,170,.16)')
      haze.addColorStop(1, 'rgba(255,247,234,0)')
      ctx.fillStyle = haze
      ctx.fillRect(0, 0, w, hgt)

      // sphere body
      const body = ctx.createRadialGradient(cx + 0.3 * R, cy - 0.42 * R, 0.05 * R, cx + 0.1 * R, cy - 0.15 * R, 1.25 * R)
      body.addColorStop(0, '#ffffff')
      body.addColorStop(0.55, '#fffaf2')
      body.addColorStop(0.85, '#fff1e0')
      body.addColorStop(1, '#ffe3c2')
      ctx.fillStyle = body
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.fill()

      // clipped inner shading + dots
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.clip()

      const inner = ctx.createRadialGradient(cx, cy, 0.8 * R, cx, cy, R)
      inner.addColorStop(0, `rgba(${ACCENT_RGB},0)`)
      inner.addColorStop(0.75, `rgba(${ACCENT_RGB},.10)`)
      inner.addColorStop(1, `rgba(${ACCENT_RGB},.42)`)
      ctx.fillStyle = inner
      ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R)
      const lin = ctx.createLinearGradient(cx - 0.8 * R, cy + 0.8 * R, cx + 0.2 * R, cy - 0.2 * R)
      lin.addColorStop(0, `rgba(${ACCENT_RGB},.30)`)
      lin.addColorStop(1, `rgba(${ACCENT_RGB},0)`)
      ctx.fillStyle = lin
      ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R)

      // land dots in 5 depth buckets
      const baseR = Math.max(0.9, 1.75 * up)
      const buckets: number[][] = [[], [], [], [], []]
      const d = dots as Float32Array
      for (let i = 0; i < dotsCount; i++) {
        const x = d[i * 3]
        const y = d[i * 3 + 1]
        const z = d[i * 3 + 2]
        const x1 = x * cl + z * sl
        const z1 = z * cl - x * sl
        const y2 = y * ct - z1 * stl
        const z2 = y * stl + z1 * ct
        if (z2 <= 0.02) continue
        const bucket = Math.min(4, Math.floor(z2 * 5.5))
        buckets[bucket].push(cx + R * x1, cy - R * y2, baseR * (0.5 + 0.5 * Math.sqrt(z2)))
      }
      ctx.fillStyle = '#111111'
      for (let b = 0; b < 5; b++) {
        const list = buckets[b]
        if (!list.length) continue
        ctx.globalAlpha = introA * (0.22 + b * 0.19)
        ctx.beginPath()
        for (let i = 0; i < list.length; i += 3) {
          const px = list[i]
          const py = list[i + 1]
          const pr = list[i + 2]
          ctx.moveTo(px + pr, py)
          ctx.arc(px, py, pr, 0, Math.PI * 2)
        }
        ctx.fill()
      }
      ctx.globalAlpha = introA
      ctx.restore()

      // rim
      ctx.lineWidth = Math.max(1, 1.4 * up)
      ctx.strokeStyle = `rgba(${ACCENT_RGB},.38)`
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,255,.9)'
      ctx.beginPath()
      ctx.arc(cx, cy, R - 0.8, -2.4, -0.3)
      ctx.stroke()

      // route arcs
      ctx.strokeStyle = `rgba(${ACCENT_RGB},.8)`
      ctx.lineWidth = Math.max(1, 1.15 * up)
      arcs.forEach((arc, ai) => {
        const p = reduced ? 1 : clamp01((t - (1.0 + ai * 0.18)) / 1.1)
        if (p <= 0) return
        const n = Math.max(2, Math.ceil(p * ARC_N))
        ctx.beginPath()
        let started = false
        for (let i = 0; i < n; i++) {
          const [x, y, z] = arc.pts[i]
          const L = arc.lifts[i]
          const x1 = x * cl + z * sl
          const z1 = z * cl - x * sl
          const y2 = y * ct - z1 * stl
          const z2 = y * stl + z1 * ct
          const X = x1 * L
          const Y = y2 * L
          const Z = z2 * L
          if (!(Z > 0 || X * X + Y * Y > 1)) {
            started = false
            continue
          }
          const sx = cx + R * X
          const sy = cy - R * Y
          if (!started) {
            ctx.moveTo(sx, sy)
            started = true
          } else ctx.lineTo(sx, sy)
        }
        ctx.stroke()
      })

      // pins + labels
      const labelSize = st.port ? Math.max(9.5, 12.5 * up) : 12.5 * up
      ctx.font = `500 ${labelSize}px "JetBrains Mono", ui-monospace, monospace`
      if ('letterSpacing' in ctx) {
        // @ts-expect-error canvas letterSpacing is not in TS lib yet
        ctx.letterSpacing = `${labelSize * 0.05}px`
      }
      ctx.textAlign = 'center'
      cityVecs.forEach(([x, y, z], i) => {
        const pinP = reduced ? 1 : clamp01((t - (0.8 + i * 0.16)) / 0.6)
        if (pinP <= 0) return
        const x1 = x * cl + z * sl
        const z1 = z * cl - x * sl
        const y2 = y * ct - z1 * stl
        const z2 = y * stl + z1 * ct
        const alpha = Math.max(0, Math.min(1, z2 * 5)) * pinP
        if (alpha <= 0.01) return
        const sx = cx + R * x1
        const sy = cy - R * y2
        const pr = Math.max(3, 4.6 * up)
        ctx.globalAlpha = introA * alpha
        ctx.fillStyle = ACCENT
        ctx.beginPath()
        ctx.arc(sx, sy, pr, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,.95)'
        ctx.lineWidth = 1.5
        ctx.stroke()
        ctx.fillStyle = '#111111'
        ctx.fillText(CITIES[i].name, sx, sy - pr - 0.55 * labelSize)
      })
      ctx.globalAlpha = introA
      ctx.restore()
    }

    // ---------- frame loop ----------
    function update(now: number) {
      const t = (now - t0) / 1000
      const scrollY = window.scrollY
      const vh = st.vh
      const vw = st.vw

      // horizon glow (transform-only movement, quantized writes)
      const e = (st.wrapperH - scrollY) / vh - 0.47
      const drawnE = e > 0.12 ? e : -0.03 + 0.15 * Math.exp((e - 0.12) / 0.15)
      const glowOpacity = 1 - easeInOutQuad(clamp01((-0.12 - e) / 0.4))
      if (glowOpacity < 0.002 || e > 1.04) {
        if (hzVisible) {
          hz.style.display = 'none'
          hzVisible = false
        }
      } else {
        if (!hzVisible) {
          hz.style.display = 'block'
          hzVisible = true
        }
        const o = Math.round(glowOpacity * 100) / 100
        if (o !== lastGlowO) {
          hz.style.opacity = String(o)
          lastGlowO = o
        }
        const Ry = 0.72 * vh
        const ty = Math.round(drawnE * vh - Ry - 1.65 * Ry)
        if (ty !== lastGlowY) {
          hzg.style.transform = `translate3d(0,${ty}px,0)`
          lastGlowY = ty
        }
      }

      // hero reactions (written only when the value stepped)
      const k = clamp01((0.95 - e) / 0.42)
      const kQ = Math.round(k * 200) / 200
      if (kQ !== lastK) {
        lastK = kQ
        const copy = copyRef.current!
        copy.style.opacity = String(1 - kQ)
        copy.style.transform = `translate3d(0,${-5 * kQ * vh}px,0)`
        if (now > entranceDoneAt || reduced) {
          hlLines.forEach((ln, i) => {
            if (kQ <= 0) {
              ln.style.transform = ''
              ln.style.textShadow = ''
              ln.style.clipPath = ''
              return
            }
            const j = ((Math.floor(kQ * 16) * 9301 + 49297) % 233280) / 233280 - 0.5
            const o = j * 0.09 * (i % 2 === 0 ? 1 : -1)
            ln.style.transform = `translateX(${o}em)`
            ln.style.textShadow = `${-1.6 * o}em 0 0 rgba(${ACCENT_RGB},${0.7 * kQ + 0.15}), ${0.8 * o}em 0 0 rgba(17,17,17,.25)`
            ln.style.clipPath = `inset(0 ${kQ * kQ * 100}% 0 0)`
          })
        }
        const chromeFade = Math.round((1 - clamp01((0.85 - e) / 0.4)) * 100) / 100
        ;[logoRef.current, navRef.current, portalRef.current].forEach((el) => {
          if (el) el.style.opacity = String(chromeFade)
        })
      }

      // globe
      const dim = 0.45 + 0.55 * clamp01(e / 0.7)
      if (e >= -0.1) drawGlobe(now, dim)
      else canvas.style.opacity = '0'
      if (st.sticky) hero.style.visibility = e < -0.06 ? 'hidden' : 'visible'

      // services scrub (skipped entirely while the scene is out of view)
      const trackTop = st.trackTop
      const A = 2.4
      const trackInView =
        scrollY + vh > trackTop - 0.25 * vh && scrollY < trackTop + st.trackH + 0.25 * vh
      if (!trackInView) return

      const q = clamp01((scrollY - trackTop) / (A * vh))
      let speedNow = 0
      if (rec) {
        speedNow = st.recSpeed
      } else if (st.lastT > 0) {
        const dt = Math.max(1, now - st.lastT)
        speedNow = ((Math.abs(scrollY - st.lastScroll) / dt) * 1000) / 32
      }
      st.speed += (speedNow - st.speed) * 0.1
      st.lastScroll = scrollY
      st.lastT = now

      const settled = q >= 0.94
      root.classList.toggle('lb-ph1', settled)

      const target = q * (st.dur - 1 / 48)
      st.cur += (target - st.cur) * (reduced ? 1 : 0.2)
      if (
        Math.abs(target - st.cur) > 0.028 &&
        !video.seeking &&
        video.readyState >= 1
      ) {
        video.currentTime = Math.max(0, Math.min(st.dur - 0.001, st.cur))
      }

      const Bv = ((st.stripW + 0.45 * vw) / vw) * 1.1
      const r = clamp01((scrollY - trackTop - A * vh) / (Bv * vh))
      const stripX = vw - r * (st.stripW + 0.45 * vw)
      strip.style.transform = `translate3d(${stripX}px,0,0)`
      const lettersX = vw - r * (st.lettersW + vw)
      letters.style.transform = `translate3d(${lettersX}px,0,0)`

      // card text sweep (cached offsets, quantized, skipped off-screen)
      cardRefs.current.forEach((_, i) => {
        const left = stripX + cardOffsets[i]
        if (left > vw + 40 || left + cardWidths[i] < -40) return
        const sPct = Math.max(-40, Math.min(160, ((0.98 - left / vw) / 0.3) * 100))
        const sQ = Math.round(sPct)
        if (sQ === cardPct[i]) return
        cardPct[i] = sQ
        const grad = `linear-gradient(90deg, #fff ${sQ - 34}%, ${ACCENT} ${sQ - 6}%, transparent ${sQ + 26}%)`
        const texts = cardTexts[i]
        for (let j = 0; j < texts.length; j++) texts[j].style.backgroundImage = grad
      })

      // readout
      const spd = Math.min(99, Math.round(st.speed))
      if (spd !== lastSpd) {
        readout.textContent = `${String(spd).padStart(2, '0')} KM/H`
        lastSpd = spd
      }
    }

    function loop(now: number) {
      if (rec) return // recorder mode drives updates manually
      update(now)
      raf = requestAnimationFrame(loop)
    }

    // ---------- rec mode ----------
    if (rec) {
      const scrollEnd = () => document.documentElement.scrollHeight - window.innerHeight
      const easeRec = (x: number) => {
        // cubic-bezier(.4,.05,.55,.95) approximated via bezier solve
        const t = x
        const p1 = 0.4
        const p2 = 0.05
        const p3 = 0.55
        const p4 = 0.95
        const f = (tt: number) =>
          ((1 - tt) ** 3 * 0 + 3 * (1 - tt) ** 2 * tt * p1 + 3 * (1 - tt) * tt ** 2 * p3 + tt ** 3 * p4)
        let lo = 0
        let hi = 1
        let tt = x
        for (let i = 0; i < 24; i++) {
          tt = (lo + hi) / 2
          if (f(tt) < t) lo = tt
          else hi = tt
        }
        void p2
        return f(tt)
      }
      window.__recTime = (v: HTMLVideoElement, time: number) => {
        const x = time <= 0.44 ? 0 : Math.min(1, (time - 0.44) / (10.56 - 0.44))
        const y = easeRec(x)
        const targetScroll = y * scrollEnd()
        st.recSpeed = Math.min(99, (Math.abs(targetScroll - st.lastScroll) * 60) / 32)
        window.scrollTo(0, targetScroll)
        st.lastScroll = targetScroll
        v.currentTime = time
        update(performance.now())
        return time
      }
      computeUnits()
      update(performance.now())
    } else {
      computeUnits()
      update(performance.now())
      raf = requestAnimationFrame(loop)
    }

    // ---------- wiring ----------
    let resizeRaf = 0
    const onResize = () => {
      cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        computeUnits()
        update(performance.now())
      })
    }
    window.addEventListener('resize', onResize)
    const onLoadedMeta = () => {
      st.dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4.04
    }
    video.addEventListener('loadedmetadata', onLoadedMeta)
    disposeVideoListener = () => video.removeEventListener('loadedmetadata', onLoadedMeta)
    document.fonts?.ready.then(() => {
      computeUnits()
      update(performance.now())
    })

    return () => {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(resizeRaf)
      window.clearTimeout(failsafe)
      window.removeEventListener('resize', onResize)
      disposeVideoListener?.()
      io.disconnect()
      ioF?.disconnect()
      if (rec) delete window.__recTime
    }
  }, [navigate])

  // ---- JSX ----
  return (
    <div id="lb-root" ref={rootRef}>
      <style dangerouslySetInnerHTML={{ __html: LB_CSS }} />
      <p className="lb-sr">
        LaneBook runs quoting, carrier tendering, live GPS tracking and proof of delivery as one
        auditable freight network. The globe shows Rotterdam, Lagos and Santos on the network.
      </p>

      <div className="lb-hwrap" ref={wrapRef}>
        <section className="lb-hero" id="top" ref={heroRef}>
          <div className="lb-gwrap" ref={gwrapRef}>
            <canvas ref={canvasRef} aria-hidden="true" />
          </div>
          <div className="lb-hf" ref={hfRef}>
            <a className="lb-logo lb-ent" href="#top" ref={logoRef} aria-label="LaneBook home">
              <LaneBookLogo fill tone="ink" word={false} />
            </a>
            <ul className="lb-vnav" ref={navRef} aria-label="Primary">
              <li>
                <a className="lb-ent" href="#about">
                  ABOUT
                </a>
              </li>
              <li>
                <a className="lb-ent" href="#services">
                  SERVICES
                </a>
              </li>
            </ul>
            <button type="button" className="lb-portal lb-ent" ref={portalRef} onClick={enterPortal}>
              Portal login
            </button>
            <div className="lb-copy" ref={copyRef}>
              <p className="lb-overline lb-ent">ONE NETWORK</p>
              <h1 className="lb-hl">
                {['EVERY LEG', 'OF THE', 'ROUTE'].map((line, i) => (
                  <span
                    key={line}
                    className="lb-ln lb-ent"
                    ref={(el) => {
                      if (el) hlLinesRef.current[i] = el
                    }}
                  >
                    {line}
                  </span>
                ))}
              </h1>
              <p className="lb-lede lb-ent">
                Quotes, carrier tendering, live GPS tracking and proof of delivery, run as one
                auditable system of record.
              </p>
              <div className="lb-btns">
                <button type="button" className="lb-pill lb-fill lb-ent" onClick={enterPortal}>
                  Get a quote
                </button>
                <a className="lb-pill lb-ghost lb-ent" href="#services">
                  Our services
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="lb-hz" ref={hzRef} aria-hidden="true">
        <div className="lb-hzg" ref={hzgRef} />
      </div>

      <section className="lb-stats" id="about" aria-label="About LaneBook">
        <div className="lb-pin">
          <div className="lb-ph lb-ent" ref={phRef}>
            <i ref={phImgRef} role="img" aria-label="Aerial view of a container port" />
          </div>
          <h2 className="lb-big">
            {['WE MOVE', 'FREIGHT.', 'WE OWN', 'THE OUTCOME.'].map((line, i) => (
              <span
                key={line}
                className="lb-ln2 lb-ent"
                ref={(el) => {
                  if (el) bigLinesRef.current[i] = el
                }}
              >
                {line}
              </span>
            ))}
          </h2>
        </div>
        <div className="lb-col">
          <div className="lb-intro lb-ent" ref={introRef}>
            <p>With every step on one record, your freight moves the way your business demands.</p>
            <p>
              From quote to carrier tender, GPS ping to signed proof of delivery, we bring together
              global lanes, local carriers and technology-driven workflows to keep your cargo
              moving.
            </p>
            <div className="lb-links">
              <a href="#services">Our services</a>
              <a href="#top">Our network</a>
            </div>
          </div>
          <ul className="lb-nums" aria-label="LaneBook in numbers">
            {STATS.map((s, i) => (
              <li
                key={s.caption}
                ref={(el) => {
                  if (el) liRefs.current[i] = el
                }}
                style={{ '--lb-hl': '0' } as React.CSSProperties}
              >
                <div
                  className="lb-n lb-ent"
                  ref={(el) => {
                    if (el) nRefs.current[i] = el
                  }}
                >
                  {s.zero}
                </div>
                <div className="lb-c">{s.caption}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="lb-track" id="services" ref={trackRef} aria-label="Our services">
        <div className="lb-scene" ref={sceneRef}>
          <video ref={videoRef} muted playsInline preload="auto" poster={VIDEO_POSTER} />
          <div className="lb-letters" ref={lettersRef} aria-hidden="true">
            OUR SERVICES
          </div>
          <div className="lb-readout" ref={readoutRef} aria-hidden="true">
            00 KM/H
          </div>
          <div className="lb-band">
            <div className="lb-strip" ref={stripRef}>
              <div className="lb-lead">
                <h2 className="lb-sh">
                  EVERYTHING YOUR
                  <br />
                  FREIGHT NEEDS.
                  <br />
                  <span className="lb-accent">IN ONE SYSTEM.</span>
                </h2>
                <div className="lb-leadp">
                  <p>
                    From quote to booking, from carrier tender to proof of delivery, LaneBook brings
                    every step of freight operations into one workflow.
                  </p>
                  <p>
                    One integrated platform means one record, one point of contact and full
                    visibility from origin to destination.
                  </p>
                </div>
              </div>
              {CARDS.map((card, i) => (
                <div
                  key={card.title[0]}
                  className={`lb-card${i === 0 ? ' lb-first' : ''}`}
                  ref={(el) => {
                    if (el) cardRefs.current[i] = el
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {ICONS[card.icon]}
                  </svg>
                  <h3 className="lb-clip">
                    {card.title[0]}
                    <br />
                    {card.title[1]}
                  </h3>
                  <p className="lb-clip">{card.body}</p>
                </div>
              ))}
            </div>
            <a className="lb-opill" ref={pillRef} href="#top">
              Our services
            </a>
          </div>
        </div>
      </section>

      <footer className="lb-foot" id="contact" aria-label="LaneBook footer">
        <div className="lb-fwrap">
          <div className="lb-fbrand lb-ent lb-fent">
            <LaneBookLogo height={40} tone="bright" wordFont="anton" />
            <p className="lb-ftag">
              The operating system for freight. One record from quote to carrier tender, GPS ping
              to signed proof of delivery.
            </p>
            <p className="lb-fmono">LAHORE — ROTTERDAM — SANTOS</p>
            <div className="lb-fcta">
              <button type="button" className="lb-pill lb-fill" onClick={enterPortal}>
                Portal login
              </button>
              <button type="button" className="lb-pill lb-ghost" onClick={openCarrier}>
                Become a carrier
              </button>
            </div>
          </div>

          <nav className="lb-fcol lb-ent lb-fent" aria-label="Footer services">
            <p className="lb-fh">Services</p>
            <ul className="lb-fl">
              <li><a href="#services">Quote &amp; book</a></li>
              <li><a href="#services">Carrier tendering</a></li>
              <li><a href="#services">Live GPS tracking</a></li>
              <li><a href="#services">Documents &amp; POD</a></li>
              <li><a href="#services">AI document data</a></li>
            </ul>
          </nav>

          <nav className="lb-fcol lb-ent lb-fent" aria-label="Footer platform">
            <p className="lb-fh">Platform</p>
            <ul className="lb-fl">
              <li><a href="#about">About LaneBook</a></li>
              <li><a href="#about">The numbers</a></li>
              <li><a href="#top">Our network</a></li>
              <li><button type="button" onClick={enterPortal}>Portal login</button></li>
            </ul>
          </nav>

          <nav className="lb-fcol lb-ent lb-fent" aria-label="Footer contact">
            <p className="lb-fh">Contact</p>
            <ul className="lb-fl">
              <li><a href="mailto:hello@lanebook.io">hello@lanebook.io</a></li>
              <li><a href="mailto:support@lanebook.io">support@lanebook.io</a></li>
              <li><a href="mailto:careers@lanebook.io">careers@lanebook.io</a></li>
            </ul>
          </nav>
        </div>

        <div className="lb-fgiant lb-ent lb-fent" aria-hidden="true">
          LANEBOOK
        </div>

        <div className="lb-fbar">
          <span>© 2025 Lanebook Freight Systems</span>
          <span>All legs. One record.</span>
          <span>PK — NL — BR</span>
        </div>
      </footer>
    </div>
  )
}
