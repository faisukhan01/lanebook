'use client'

/*
 * LaneBook landing page — scroll-driven brand experience.
 * Amber/orange palette (accent #f26522, deep #e4520d/#bd440b).
 *
 * Sections: full-bleed daylight truck-highway hero (real drone stock footage
 * of semis on a green highway, not AI) under a fixed glass navbar -> editorial
 * "WE MOVE FREIGHT / WE OWN THE OUTCOME" statement sheet with count-up stats
 * -> scrubbed-video services scene. The hero is a plain in-flow 100svh
 * section: text and video scroll away together, so the frame never goes
 * empty mid-scroll. One rAF loop drives everything.
 */

import { useEffect, useRef, useState } from 'react'
import { LaneBookLogo } from '@/components/lanebook/brand-logo'
import { useAppStore } from '@/lib/store/app-store'

// Self-hosted and re-encoded all-intra (every frame a keyframe): scroll-scrubbed
// seeks resolve in a single frame decode, which is what keeps the services
// scene butter-smooth instead of hitching on network range requests.
const VIDEO_1080 = '/videos/scene-stack-hd.mp4'
const VIDEO_720 = '/videos/scene-stack-sd.mp4'
const VIDEO_POSTER = '/videos/scene-stack-poster.jpg'
const PORT_PHOTO =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261116_131941_31d10ef7-4bff-4a6b-94a7-27e15c950f26.png&w=1200&q=85'

const ACCENT = '#f26522'
const ACCENT_RGB = '242,101,34'

const LB_CSS = `
#lb-root{
  --lb-accent:${ACCENT};
  --lb-accent-deep:#bd440b;
  --lb-ink:#111111;
  --lb-muted:#5d6270;
  --lb-muted2:#6b6f78;
  --lb-giant:#e9e9e9;
  --lb-hair:#d9dbe0;
  --us:1;--u:1;
  --edge-px:0px;--scene-line:100vh;
  position:relative;background:#fff;color:var(--lb-ink);
  font-family:var(--font-body),system-ui,sans-serif;
  overflow-x:clip;
}
#lb-root *{box-sizing:border-box}
#lb-root a{color:inherit;text-decoration:none}
#lb-root button{background:none;border:0;font:inherit;color:inherit;cursor:pointer}
#lb-root :focus-visible{outline:2px solid var(--lb-accent);outline-offset:3px}
.lb-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
#lb-root.lb-js-anim .lb-ent{opacity:0}
#lb-root.lb-anim-done .lb-ent{opacity:1}

/* ---------- fixed glass navbar ---------- */
.lb-nav{position:fixed;top:0;left:0;right:0;z-index:60;height:76px;display:flex;align-items:center;justify-content:space-between;gap:26px;padding:0 clamp(20px,4.2vw,52px);transition:background-color .35s ease,height .3s ease,box-shadow .35s ease}
.lb-nav.lb-scrolled{height:62px;background:rgba(13,10,7,.8);-webkit-backdrop-filter:blur(16px) saturate(1.25);backdrop-filter:blur(16px) saturate(1.25);box-shadow:0 1px 0 rgba(255,255,255,.09),0 14px 34px -20px rgba(0,0,0,.65)}
.lb-navlogo{display:flex;align-items:center;flex-shrink:0}
.lb-navlinks{display:flex;align-items:center;gap:clamp(18px,2.4vw,34px)}
#lb-root .lb-navlinks a,#lb-root .lb-navlinks button{position:relative;font-family:var(--font-mono),ui-monospace,monospace;font-weight:400;font-size:12px;line-height:1;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.78);padding:8px 2px;transition:color .25s}
#lb-root .lb-navlinks a::after,#lb-root .lb-navlinks button::after{content:'';position:absolute;left:0;right:0;bottom:2px;height:2px;background:var(--lb-accent);transform:scaleX(0);transform-origin:right;transition:transform .3s cubic-bezier(.2,.7,.2,1)}
#lb-root .lb-navlinks a:hover,#lb-root .lb-navlinks button:hover,#lb-root .lb-navlinks a:focus-visible,#lb-root .lb-navlinks button:focus-visible{color:#fff}
#lb-root .lb-navlinks a:hover::after,#lb-root .lb-navlinks button:hover::after,#lb-root .lb-navlinks a:focus-visible::after,#lb-root .lb-navlinks button:focus-visible::after{transform:scaleX(1);transform-origin:left}
.lb-navcta{display:flex;align-items:center;gap:14px;flex-shrink:0}
#lb-root .lb-navlogin{display:inline-flex;align-items:center;height:40px;padding:0 22px;border-radius:999px;background:var(--lb-accent);color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-size:11.5px;letter-spacing:.12em;text-transform:uppercase;transition:background-color .25s,transform .25s}
#lb-root .lb-navlogin:hover{background:var(--lb-accent-deep);transform:translateY(-1px)}
.lb-burger{display:none;flex-direction:column;justify-content:center;align-items:center;gap:5px;width:44px;height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.06);flex-shrink:0}
.lb-burger span{display:block;width:20px;height:2px;border-radius:2px;background:var(--lb-accent);transition:transform .3s cubic-bezier(.2,.7,.2,1),opacity .2s}
.lb-burger.lb-open span:nth-child(1){transform:translateY(7px) rotate(45deg)}
.lb-burger.lb-open span:nth-child(2){opacity:0}
.lb-burger.lb-open span:nth-child(3){transform:translateY(-7px) rotate(-45deg)}
@media (max-width:900px){
  .lb-nav{height:64px;padding:0 16px 0 18px;gap:14px}
  .lb-nav.lb-scrolled{height:56px}
  .lb-navlinks{display:none}
  .lb-burger{display:inline-flex}
  .lb-navlogin{height:36px;padding:0 16px;font-size:10.5px}
  #lb-root .lb-navlogin{height:36px;padding:0 16px;font-size:10.5px}
}

/* ---------- mobile menu ---------- */
.lb-mmenu{position:fixed;inset:0;z-index:55;display:flex;flex-direction:column;justify-content:flex-end;gap:34px;padding:104px 30px max(44px,env(safe-area-inset-bottom,0px));background:rgba(10,8,6,.62);-webkit-backdrop-filter:blur(20px) saturate(1.2);backdrop-filter:blur(20px) saturate(1.2);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .35s ease,visibility .35s ease}
.lb-mmenu.lb-open{opacity:1;visibility:visible;pointer-events:auto}
.lb-mmenu nav{display:flex;flex-direction:column}
#lb-root .lb-mlink{display:flex;align-items:baseline;justify-content:space-between;gap:14px;padding:16px 2px;border-bottom:1px solid rgba(255,255,255,.12);font-family:var(--font-display),Impact,sans-serif;font-weight:600;font-size:clamp(30px,8.4vw,44px);line-height:1;text-transform:uppercase;color:#fff;text-align:left;opacity:0;transform:translateX(-26px);transition:opacity .45s cubic-bezier(.2,.7,.2,1),transform .45s cubic-bezier(.2,.7,.2,1),color .25s}
#lb-root .lb-mmenu.lb-open .lb-mlink{opacity:1;transform:none}
#lb-root .lb-mlink:hover,#lb-root .lb-mlink:focus-visible{color:var(--lb-accent)}
.lb-midx{font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.18em;color:var(--lb-accent)}
.lb-mcta{display:flex;flex-wrap:wrap;gap:12px}

/* ---------- video hero ---------- */
.lb-hwrap{position:relative}
.lb-hero{position:relative;z-index:1;height:100vh;height:100svh;overflow:hidden;background:#171208 url('/videos/hero-poster.jpg') 50% 42%/cover no-repeat}
.lb-hvideo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 42%}
.lb-hshade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(11,8,5,.86) 0%,rgba(11,8,5,.66) 30%,rgba(11,8,5,.26) 62%,rgba(11,8,5,.1) 100%),linear-gradient(0deg,rgba(11,8,5,.62) 0%,rgba(11,8,5,0) 30%),linear-gradient(180deg,rgba(11,8,5,.52) 0%,rgba(11,8,5,0) 24%)}
.lb-hinner{position:relative;z-index:2;height:100%;display:flex;align-items:center;padding:clamp(96px,11vh,124px) clamp(22px,7vw,104px) clamp(100px,13vh,128px)}
.lb-hcopy{max-width:680px;will-change:transform,opacity}
.lb-overline{display:inline-flex;align-items:center;gap:14px;font-family:var(--font-mono),ui-monospace,monospace;font-weight:500;font-size:clamp(11px,.92vw,13.5px);line-height:1;text-transform:uppercase;letter-spacing:.24em;color:var(--lb-accent)}
.lb-overline::before{content:'';width:36px;height:2px;background:var(--lb-accent);flex-shrink:0}
.lb-hl{margin-top:16px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(46px,min(8.6vw,13.5vh),122px);line-height:.97;letter-spacing:.012em;text-transform:uppercase;color:#fff;text-shadow:0 2px 26px rgba(11,8,5,.4)}
.lb-hl .lb-accentw{color:var(--lb-accent)}
.lb-ln{display:block;white-space:nowrap}
.lb-lede{margin-top:24px;font-family:var(--font-body),system-ui,sans-serif;font-weight:400;font-size:clamp(15px,1.3vw,18px);line-height:1.55;color:rgba(255,255,255,.85);max-width:470px}
.lb-btns{margin-top:30px;display:flex;flex-wrap:wrap;gap:14px}
#lb-root .lb-pill{display:inline-flex;align-items:center;justify-content:center;height:46px;padding:0 28px;border-radius:999px;border:1.3px solid var(--lb-accent);font-family:var(--font-mono),ui-monospace,monospace;font-weight:500;font-size:12px;letter-spacing:.1em;text-transform:uppercase;transition:background-color .25s,color .25s,border-color .25s,transform .25s}
#lb-root .lb-pill:hover{transform:translateY(-1px)}
#lb-root .lb-pill.lb-fill{background:var(--lb-accent);color:#fff}
#lb-root .lb-pill.lb-fill:hover{background:var(--lb-accent-deep);border-color:var(--lb-accent-deep)}
#lb-root .lb-pill.lb-ghost{background:rgba(255,255,255,.04);color:#fff;border-color:rgba(255,255,255,.55)}
#lb-root .lb-pill.lb-ghost:hover{background:var(--lb-accent);border-color:var(--lb-accent);color:#fff}
.lb-hchips{position:absolute;left:clamp(22px,7vw,104px);right:clamp(22px,7vw,104px);bottom:26px;z-index:2;display:flex;flex-wrap:wrap;gap:12px 30px;list-style:none}
.lb-hchip{display:flex;align-items:center;gap:10px;font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.72)}
.lb-hchip::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--lb-accent);flex-shrink:0}

/* ---------- hero aesthetic labeling (mono HUD + hairline doodles) ----------
 * Static overlay, CSS-only entrance: zero per-frame JS, zero repaint —
 * scroll smoothness is non-negotiable, so the layer never touches the
 * rAF loop. */
.lb-hfx{position:absolute;inset:0;z-index:2;pointer-events:none;font-family:var(--font-mono),ui-monospace,monospace}
.lb-hfx svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible;animation:lb-hfx-in 1s cubic-bezier(.2,.7,.2,1) 1.5s backwards}
.lb-hfx path{fill:none;stroke-width:1.5;vector-effect:non-scaling-stroke}
.lb-hfx .h-cross{stroke:rgba(255,255,255,.42)}
.lb-hfx .h-brk{stroke:rgba(255,255,255,.4)}
.lb-hfx .h-route{stroke:rgba(242,101,34,.8);stroke-dasharray:5 6}
.lb-hfx .h-dim{stroke:rgba(255,255,255,.26);stroke-dasharray:2 5}
.lb-hfx circle{fill:var(--lb-accent);stroke:none}
.lb-hfx .h-open{fill:none;stroke:rgba(255,255,255,.85);stroke-width:1.2;vector-effect:non-scaling-stroke}
.lb-hal{position:absolute;white-space:nowrap;animation:lb-hfx-in .8s cubic-bezier(.2,.7,.2,1) backwards;text-shadow:0 1px 10px rgba(11,8,5,.55)}
.lb-halt{display:flex;align-items:center;gap:10px;margin:0;font-size:clamp(10.5px,.95vw,13.5px);line-height:1;letter-spacing:.16em;font-weight:500;text-transform:uppercase;color:rgba(255,255,255,.9)}
.lb-halt i{font-style:normal;color:var(--lb-accent);font-size:.82em;letter-spacing:.12em}
.lb-hald{margin:7px 0 0;font-size:clamp(9.5px,.8vw,11.5px);line-height:1.4;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.52)}
.lb-hal.lb-right .lb-halt{justify-content:flex-end}
.lb-hal.lb-right .lb-hald{text-align:right}
@keyframes lb-hfx-in{from{opacity:0;translate:0 12px}to{opacity:1;translate:0 0}}
#lb-root.lb-hp .hfx-m{display:none}

/* ---------- footer ---------- */
.lb-foot{position:relative;z-index:5;background:#0b0a08;color:#fff;overflow:hidden}
.lb-foot::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent 0,rgba(242,101,34,.6) 50%,transparent 100%)}
.lb-fwrap{position:relative;z-index:1;max-width:1440px;margin:0 auto;padding:88px 40px 0;display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:56px}
.lb-fbrand .lblg{margin-bottom:26px}
.lb-ftag{max-width:360px;font-size:14.5px;line-height:1.6;color:rgba(255,255,255,.62)}
.lb-fmono{margin-top:18px;font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.14em;color:rgba(242,101,34,.85)}
.lb-fcta{margin-top:26px;display:flex;flex-wrap:wrap;gap:12px}
#lb-root .lb-foot .lb-pill.lb-ghost:hover{color:#0b0a08}
.lb-fh{font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;font-weight:400;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.38)}
.lb-fl{list-style:none;margin-top:20px;display:flex;flex-direction:column;gap:13px}
#lb-root .lb-fl a,#lb-root .lb-fl button{font-family:var(--font-body),system-ui,sans-serif;font-size:14px;color:rgba(255,255,255,.66);transition:color .25s;text-align:left;padding:0}
#lb-root .lb-fl a:hover,#lb-root .lb-fl button:hover{color:var(--lb-accent)}
.lb-fgiant{position:absolute;left:50%;bottom:-.06em;translate:-50% 0;z-index:0;text-align:center;font-family:var(--font-display),Impact,sans-serif;font-size:min(16.5vw,236px);line-height:.8;letter-spacing:.015em;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1px rgba(255,255,255,.12);user-select:none;pointer-events:none}
.lb-fbar{position:relative;z-index:1;max-width:1440px;margin:30px auto 0;padding:22px 40px calc(26px + env(safe-area-inset-bottom,0px));display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;border-top:1px solid rgba(255,255,255,.08)}
.lb-fbar span{font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.42)}
@media (max-width:980px){
  .lb-fwrap{grid-template-columns:1fr 1fr;gap:44px;padding:64px 22px 0}
  .lb-fbrand{grid-column:1/-1}
}
@media (max-width:560px){
  .lb-fwrap{grid-template-columns:1fr;gap:36px}
  .lb-fbar{flex-direction:column;align-items:flex-start;gap:8px}
  .lb-fgiant{font-size:14.5vw}
}

/* ---------- about / statement sheet ---------- */
.lb-stats{position:relative;z-index:3;background:#fff}
.lb-stats::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent 0,rgba(242,101,34,.5) 50%,transparent 100%)}
.lb-ab{position:relative;max-width:1440px;margin:0 auto;padding:clamp(76px,9.5vw,130px) clamp(22px,6vw,88px) clamp(66px,7.5vw,104px);overflow:hidden}
.lb-ab>*{position:relative;z-index:1}
.lb-abwm{position:absolute;right:-.05em;bottom:-.16em;z-index:0;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(110px,21vw,330px);line-height:.8;letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1.5px rgba(17,17,17,.06);pointer-events:none;user-select:none}
.lb-kicker{display:inline-flex;align-items:center;gap:14px;font-family:var(--font-mono),ui-monospace,monospace;font-size:clamp(11px,.9vw,13px);line-height:1;letter-spacing:.26em;text-transform:uppercase;color:var(--lb-accent-deep)}
.lb-kicker::before{content:'';width:38px;height:2px;background:var(--lb-accent);flex-shrink:0}
.lb-big{margin-top:24px;font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(26px,8.6vw,136px);line-height:.97;letter-spacing:.008em;text-transform:uppercase;color:var(--lb-ink)}
.lb-big .lb-ln2{display:block;white-space:nowrap}
.lb-big .lb-outcome{color:var(--lb-accent)}
.lb-abrow{margin-top:clamp(44px,5.2vw,80px);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,4.5vw,76px);align-items:center}
.lb-ph{position:relative;width:100%;aspect-ratio:440/236;overflow:hidden;background:#1d3b44}
.lb-ph i{position:absolute;inset:0;background:#1d3b44 url('${PORT_PHOTO}') 50% 50%/cover no-repeat;will-change:transform}
.lb-ph::after{content:'';position:absolute;inset:12px;border:1px solid rgba(255,255,255,.4);pointer-events:none}
.lb-phcap{margin-top:14px;display:flex;align-items:center;gap:10px;font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--lb-muted2)}
.lb-phcap::before{content:'';width:6px;height:6px;background:var(--lb-accent);flex-shrink:0}
.lb-intro{max-width:580px}
.lb-intro p{margin:0}
.lb-leadline{font-weight:600;font-size:clamp(19px,1.7vw,26px);line-height:1.42;color:var(--lb-ink)}
.lb-leadline .lb-amber{color:var(--lb-accent-deep)}
.lb-intro p+p{margin-top:18px}
.lb-intro .lb-body{font-size:clamp(14.5px,1.1vw,16.5px);line-height:1.68;color:var(--lb-muted2)}
.lb-links{margin-top:28px;display:flex;flex-wrap:wrap;gap:14px 34px}
.lb-links a{display:inline-flex;align-items:center;gap:9px;font-weight:600;font-size:14.5px;line-height:1.2;color:var(--lb-ink);text-decoration:none;border-bottom:1.5px solid var(--lb-ink);padding-bottom:4px;transition:color .25s,border-color .25s}
.lb-links a::after{content:'\\2192';font-family:var(--font-mono),ui-monospace,monospace;font-size:13px;color:var(--lb-accent-deep);transition:transform .3s cubic-bezier(.2,.7,.2,1)}
.lb-links a:hover,.lb-links a:focus-visible{color:var(--lb-accent-deep);border-color:var(--lb-accent-deep)}
.lb-links a:hover::after,.lb-links a:focus-visible::after{transform:translateX(4px)}
.lb-statmeta{margin-top:clamp(56px,6.5vw,104px);display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding-bottom:16px;border-bottom:2px solid var(--lb-ink);font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;line-height:1.3;letter-spacing:.18em;text-transform:uppercase;color:var(--lb-muted)}
.lb-statmeta .lb-smtag{color:var(--lb-accent-deep)}
.lb-nums{list-style:none;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:30px clamp(18px,2.4vw,40px);padding:28px 0 0;margin:0}
.lb-nums li{position:relative;height:auto}
.lb-nums li::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:var(--lb-hair);transform:scaleX(var(--lb-hl,1));transform-origin:left}
.lb-n{font-family:var(--font-display),Impact,sans-serif;font-weight:700;font-size:clamp(42px,4.7vw,74px);line-height:1;color:var(--lb-accent);white-space:nowrap;font-variant-numeric:tabular-nums;will-change:transform,clip-path}
.lb-c{margin-top:10px;font-size:13.5px;line-height:1.45;color:var(--lb-muted2)}
.lb-hair-run{transition:--lb-hl .9s cubic-bezier(.7,0,.2,1) .06s}
@media (max-width:1020px){
  .lb-abrow{grid-template-columns:1fr;gap:38px}
  .lb-abmedia{max-width:660px}
  .lb-nums{grid-template-columns:repeat(2,minmax(0,1fr));gap:26px 20px}
  .lb-nums li:last-child{grid-column:1/-1}
}
@media (max-width:560px){
  .lb-nums{grid-template-columns:1fr;gap:22px}
  .lb-statmeta{flex-direction:column;align-items:flex-start;gap:6px}
}

/* ---------- services ---------- */
.lb-track{position:relative;z-index:4;background:#fff}
.lb-scene{position:sticky;top:0;height:100vh;height:100lvh;overflow:hidden;background:linear-gradient(#fff 0,#fff var(--scene-line),#111 var(--scene-line),#111 100%)}
.lb-scene video{position:absolute;display:block;max-width:none}
.lb-letters{position:absolute;left:0;white-space:nowrap;text-transform:uppercase;font-family:var(--font-display),Impact,sans-serif;font-weight:600;font-size:calc(330*var(--u)*1px);line-height:.8;color:var(--lb-giant);mix-blend-mode:darken;will-change:transform}
.lb-readout{position:absolute;left:calc(26*var(--u)*1px);top:calc(52*var(--u)*1px);font-family:var(--font-mono),ui-monospace,monospace;font-weight:400;font-size:calc(10.5*var(--u)*1px);letter-spacing:.06em;color:var(--lb-ink);opacity:0;transition:opacity .5s}
#lb-root.lb-ph1 .lb-readout{opacity:1}
.lb-band{position:absolute;left:0;right:0;top:var(--edge-px);bottom:0;color:#fff}
.lb-strip{position:absolute;left:0;top:calc(76*var(--u)*1px);display:flex;gap:calc(120*var(--u)*1px);will-change:transform}
.lb-lead{display:flex;gap:calc(64*var(--u)*1px);flex-shrink:0}
.lb-sh{font-family:var(--font-display),Impact,sans-serif;font-weight:600;font-size:calc(64*var(--u)*1px);line-height:.98;text-transform:uppercase;white-space:nowrap;color:#fff}
.lb-sh .lb-accent{color:var(--lb-accent)}
.lb-leadp{width:calc(250*var(--u)*1px);font-size:calc(12*var(--u)*1px);line-height:1.5;color:rgba(255,255,255,.62);flex-shrink:0}
.lb-leadp p+p{margin-top:1em}
.lb-card{width:calc(270*var(--u)*1px);padding:0 calc(30*var(--u)*1px);border-left:1px solid rgba(255,255,255,.12);flex-shrink:0}
.lb-card.lb-first{border-left:0;padding-left:0}
.lb-card svg{width:calc(38*var(--u)*1px);height:calc(38*var(--u)*1px);stroke:#fff;stroke-width:1.4;fill:none;stroke-linecap:round;stroke-linejoin:round}
.lb-card h3{margin-top:calc(22*var(--u)*1px);font-family:var(--font-display),Impact,sans-serif;font-weight:600;font-size:calc(26*var(--u)*1px);line-height:1.05;text-transform:uppercase;color:#fff}
.lb-card p{margin-top:calc(14*var(--u)*1px);font-size:calc(12.4*var(--u)*1px);line-height:1.5;color:#fff}
.lb-clip{-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important}
.lb-opill{position:absolute;left:50%;bottom:calc(36*var(--u)*1px);transform:translateX(-50%);border:1px solid rgba(255,255,255,.7);border-radius:999px;padding:calc(11*var(--u)*1px) calc(22*var(--u)*1px);font-weight:500;font-size:calc(10*var(--u)*1px);letter-spacing:.1em;text-transform:uppercase;color:#fff;opacity:0;translate:0 24px;transition:opacity .6s cubic-bezier(.2,.7,.2,1),translate .6s cubic-bezier(.2,.7,.2,1)}
#lb-root.lb-ph1 .lb-opill{opacity:1;translate:0 0}

/* ---------- portrait phones / portrait tablets ---------- */
.lb-port .lb-hero{height:auto;min-height:100svh;display:flex;flex-direction:column;justify-content:center}
.lb-port .lb-hinner{height:auto;padding-top:96px;padding-bottom:64px}
.lb-port .lb-hchips{position:static;order:3;margin:30px 22px 44px}
.lb-port .lb-hl{font-size:min(21vw,112px)}
.lb-port .lb-lede{max-width:430px}
.lb-port .lb-btns{margin-top:22px;gap:10px}
.lb-port .lb-pill{height:44px;padding:0 22px;font-size:11px;border-width:1.3px}

/* ---------- short landscape phones ---------- */
.lb-land .lb-hero{height:auto;min-height:100svh}
.lb-land .lb-hinner{height:auto;padding-top:76px;padding-bottom:70px}
.lb-land .lb-hchips{position:static;order:3;margin:22px 22px 32px}
.lb-land .lb-hl{font-size:clamp(38px,10vh,72px)}

/* ---------- services phone / landscape framing ---------- */
.lb-hp .lb-strip{top:calc(var(--scene-line) - var(--edge-px) + 12px);gap:calc(56*var(--u)*1px);padding-left:22px}
.lb-hp .lb-lead{flex-direction:column;gap:calc(24*var(--u)*1px)}
.lb-hp .lb-sh{font-size:calc(46*var(--u)*1px)}
.lb-hp .lb-leadp{width:calc(300*var(--u)*1px);font-size:calc(13*var(--u)*1px)}
.lb-hp .lb-card{width:calc(250*var(--u)*1px)}
.lb-hp .lb-card p{font-size:calc(13*var(--u)*1px)}
.lb-hp .lb-readout{left:auto;right:16px;top:auto;bottom:14px;font-size:11px;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.4)}

/* ---------- scene annotations (aesthetic labeling + doodles) ---------- */
.lb-vfx{position:absolute;z-index:1;pointer-events:none;font-family:var(--font-mono),ui-monospace,monospace;color:var(--lb-ink)}
.lb-vfx svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block}
.lb-vfx path{fill:none;stroke:rgba(17,17,17,.42);stroke-width:1.6;vector-effect:non-scaling-stroke}
.lb-vfx .lb-ambdash{stroke:var(--lb-accent);stroke-width:1.8;stroke-dasharray:6 7;opacity:0;transition:opacity .5s ease .2s}
#lb-root.lb-ann.lb-sh2 .lb-ambdash{opacity:1}
.lb-vfx circle{fill:var(--lb-accent);stroke:none;opacity:0;transition:opacity .45s ease .5s}
.lb-vfx .lb-elc{fill:none;stroke:var(--lb-accent);stroke-width:1.8;stroke-dasharray:7 8;opacity:0;transition:opacity .6s ease .3s}
#lb-root.lb-ann.lb-sh1 .lb-elc{opacity:.85}
#lb-root .lb-vfx{opacity:0;transition:opacity .55s ease}
#lb-root.lb-ann .lb-vfx{opacity:1}
/* scene chrome — viewport-pinned, safe at every breakpoint */
.lb-ui{position:absolute;inset:0;z-index:2;pointer-events:none;font-family:var(--font-mono),ui-monospace,monospace;color:var(--lb-ink)}
.lb-corner{position:absolute;width:clamp(22px,3vw,42px);height:clamp(22px,3vw,42px);border:0 solid rgba(189,68,11,.6);opacity:0;transition:opacity .6s ease .15s}
.lb-corner.c-tl{top:12px;left:12px;border-top-width:2px;border-left-width:2px}
.lb-corner.c-tr{top:12px;right:12px;border-top-width:2px;border-right-width:2px}
.lb-corner.c-bl{bottom:12px;left:12px;border-bottom-width:2px;border-left-width:2px}
.lb-corner.c-br{bottom:12px;right:12px;border-bottom-width:2px;border-right-width:2px}
#lb-root.lb-ann .lb-corner{opacity:1}
.lb-sprog{position:absolute;left:0;right:0;bottom:0;height:3px;z-index:6;background:rgba(255,255,255,.16);opacity:0;transition:opacity .5s ease;pointer-events:none}
.lb-sprog i{display:block;height:100%;background:var(--lb-accent);transform:scaleX(0);transform-origin:left;will-change:transform}
#lb-root.lb-ann .lb-sprog{opacity:1}
.lb-al{position:absolute;opacity:0;translate:0 12px;transition:opacity .5s cubic-bezier(.2,.7,.2,1),translate .5s cubic-bezier(.2,.7,.2,1);white-space:nowrap}
.lb-alt{display:flex;align-items:center;gap:10px;margin:0;font-size:calc(15*var(--u)*1px);line-height:1;letter-spacing:.13em;font-weight:500;text-transform:uppercase;color:var(--lb-ink);text-shadow:0 1px 0 rgba(255,255,255,.65)}
.lb-alt i{font-style:normal;color:var(--lb-accent-deep);font-size:calc(11.5*var(--u)*1px);letter-spacing:.1em}
.lb-ald{margin:8px 0 0;font-size:calc(11.5*var(--u)*1px);line-height:1.45;letter-spacing:.11em;text-transform:uppercase;color:rgba(17,17,17,.6);text-shadow:0 1px 0 rgba(255,255,255,.55)}
.lb-al.lb-right .lb-alt{justify-content:flex-end}
.lb-al.lb-right .lb-ald{text-align:right}
.lb-al.lb-white .lb-alt{color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.5)}
.lb-al.lb-white .lb-ald{color:rgba(255,255,255,.62);text-shadow:0 1px 8px rgba(0,0,0,.5)}
.al-hud{border:1px solid rgba(17,17,17,.32);background:rgba(255,255,255,.82);padding:12px 16px 13px;box-shadow:0 16px 34px -24px rgba(17,17,17,.5)}
.lb-bcode{width:calc(118*var(--u)*1px);height:calc(30*var(--u)*1px);display:block;margin-bottom:10px}
.lb-bcode path{stroke:rgba(255,255,255,.85);stroke-width:2.4;fill:none}
.lb-al.lb-right .lb-bcode{margin-left:auto}
.lb-huddot{width:7px;height:7px;border-radius:50%;background:var(--lb-accent);flex-shrink:0;box-shadow:0 0 0 0 rgba(242,101,34,.5);animation:lb-hudp 2.2s ease-out infinite}
@keyframes lb-hudp{0%{box-shadow:0 0 0 0 rgba(242,101,34,.5)}70%{box-shadow:0 0 0 8px rgba(242,101,34,0)}100%{box-shadow:0 0 0 0 rgba(242,101,34,0)}}
.lb-seq{display:none}
#lb-root.lb-sh1 .lb-seq1{display:inline}
#lb-root.lb-sh2 .lb-seq2{display:inline}
#lb-root.lb-sh3 .lb-seq3{display:inline}
#lb-root.lb-ann .al-hud,#lb-root.lb-ann .al-fl,#lb-root.lb-ann .al-man{opacity:1;translate:0 0}
#lb-root.lb-ann.lb-sh1 .al-a2,#lb-root.lb-ann.lb-sh1 .al-a4,#lb-root.lb-ann.lb-sh1 .al-a7,#lb-root.lb-ann.lb-sh1 .al-a8,#lb-root.lb-ann.lb-sh2 .al-b5,#lb-root.lb-ann.lb-sh2 .al-b6,#lb-root.lb-ann.lb-sh2 .al-b7,#lb-root.lb-ann.lb-sh2 .al-b8,#lb-root.lb-ann.lb-sh3 .al-c7,#lb-root.lb-ann.lb-sh3 .al-c8,#lb-root.lb-ann.lb-sh3 .al-c9,#lb-root.lb-ann.lb-sh3 .al-c10{opacity:1;translate:0 0}
#lb-root.lb-ann.lb-sh1 .al-a2{transition-delay:.12s}
#lb-root.lb-ann.lb-sh1 .al-a4{transition-delay:.24s}
#lb-root.lb-ann.lb-sh1 .al-a7{transition-delay:.36s}
#lb-root.lb-ann.lb-sh1 .al-a8{transition-delay:.48s}
#lb-root.lb-ann.lb-sh2 .al-b5{transition-delay:.12s}
#lb-root.lb-ann.lb-sh2 .al-b6{transition-delay:.24s}
#lb-root.lb-ann.lb-sh2 .al-b7{transition-delay:.36s}
#lb-root.lb-ann.lb-sh2 .al-b8{transition-delay:.48s}
#lb-root.lb-ann.lb-sh3 .al-c7{transition-delay:.12s}
#lb-root.lb-ann.lb-sh3 .al-c8{transition-delay:.24s}
#lb-root.lb-ann.lb-sh3 .al-c9{transition-delay:.36s}
#lb-root.lb-ann.lb-sh3 .al-c10{transition-delay:.48s}
.lb-draw path{stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .85s cubic-bezier(.7,0,.2,1)}
#lb-root.lb-ann.lb-sh1 .dw-a2 path{stroke-dashoffset:0;transition-delay:.3s}
#lb-root.lb-ann.lb-sh1 .dw-a4 path{stroke-dashoffset:0;transition-delay:.42s}
#lb-root.lb-ann.lb-sh1 .dw-a7 path{stroke-dashoffset:0;transition-delay:.54s}
#lb-root.lb-ann.lb-sh1 .dw-a8 path{stroke-dashoffset:0;transition-delay:.6s}
#lb-root.lb-ann.lb-sh2 .dw-b5 path{stroke-dashoffset:0;transition-delay:.3s}
#lb-root.lb-ann.lb-sh2 .dw-b7 path{stroke-dashoffset:0;transition-delay:.42s}
#lb-root.lb-ann.lb-sh2 .dw-b8 path{stroke-dashoffset:0;transition-delay:.54s}
#lb-root.lb-ann.lb-sh3 .dw-c7 path{stroke-dashoffset:0;transition-delay:.3s}
#lb-root.lb-ann.lb-sh3 .dw-c8 path,#lb-root.lb-ann.lb-sh3 .dw-c8h path{stroke-dashoffset:0;transition-delay:.42s}
#lb-root.lb-ann.lb-sh3 .dw-c9 path,#lb-root.lb-ann.lb-sh3 .dw-c10 path{stroke-dashoffset:0;transition-delay:.54s}
#lb-root.lb-ann.lb-sh1 .dt-a2,#lb-root.lb-ann.lb-sh1 .dt-a4,#lb-root.lb-ann.lb-sh1 .dt-a7,#lb-root.lb-ann.lb-sh1 .dt-a8,#lb-root.lb-ann.lb-sh2 .dt-b5,#lb-root.lb-ann.lb-sh2 .dt-b6,#lb-root.lb-ann.lb-sh2 .dt-b7,#lb-root.lb-ann.lb-sh2 .dt-b8,#lb-root.lb-ann.lb-sh3 .dt-c7,#lb-root.lb-ann.lb-sh3 .dt-c8,#lb-root.lb-ann.lb-sh3 .dt-c9,#lb-root.lb-ann.lb-sh3 .dt-c10{opacity:1}
.lb-hp .lb-vfx{display:none}
.lb-hp .al-fl{display:none}
.lb-hp .al-hud{left:16px!important;top:74px!important}
.lb-hp .al-man{left:auto!important;right:14px!important;top:auto!important;bottom:40px!important}
.lb-hp .lb-opill{bottom:118px}
.lb-hp .lb-letters{font-size:calc(150*var(--u)*1px)}
@media (prefers-reduced-motion:reduce){
  #lb-root .lb-vfx,#lb-root .lb-al,#lb-root .lb-draw path,#lb-root .lb-vfx circle{transition:none!important;animation:none!important}
  .lb-hfx svg,.lb-hal,.lb-huddot{animation:none!important}
  .lb-corner,.lb-sprog{transition:none!important}
}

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
  const [menuOpen, setMenuOpen] = useState(false)

  // lock page scroll while the mobile menu is open
  useEffect(() => {
    if (!menuOpen) return
    const prev = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = prev
    }
  }, [menuOpen])

  const rootRef = useRef<HTMLDivElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const heroVideoRef = useRef<HTMLVideoElement>(null)
  const logoRef = useRef<HTMLAnchorElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const portalRef = useRef<HTMLButtonElement>(null)
  const copyRef = useRef<HTMLDivElement>(null)
  const hlLinesRef = useRef<HTMLSpanElement[]>([])
  const phRef = useRef<HTMLDivElement>(null)
  const phImgRef = useRef<HTMLElement>(null)
  const bigLinesRef = useRef<HTMLSpanElement[]>([])
  const introRef = useRef<HTMLDivElement>(null)
  const liRefs = useRef<HTMLLIElement[]>([])
  const nRefs = useRef<HTMLDivElement[]>([])
  const trackRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const vfxRef = useRef<HTMLDivElement>(null)
  const lettersRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<HTMLDivElement[]>([])
  const pillRef = useRef<HTMLAnchorElement>(null)
  const sprogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const root = rootRef.current!
    const hero = heroRef.current!
    const heroVideo = heroVideoRef.current!
    const ph = phRef.current!
    const phImg = phImgRef.current!
    const intro = introRef.current!
    const track = trackRef.current!
    const scene = sceneRef.current!
    const video = videoRef.current!
    const vfx = vfxRef.current!
    const letters = lettersRef.current!
    const readout = readoutRef.current!
    const strip = stripRef.current!
    const pill = pillRef.current!
    const sprog = sprogRef.current!

    registerHl()

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rec = new URLSearchParams(window.location.search).get('rec') === '1'

    // ---------- state ----------
    const st = {
      vw: 0,
      vh: 0,
      u: 1,
      port: false,
      land: false,
      hp: false,
      heroH: 0,
      trackTop: 0,
      trackH: 0,
      stripW: 0,
      lettersW: 0,
      dur: 4.04,
      cur: 0,
      lastSeek: -1,
      lastScroll: 0,
      lastT: 0,
      frameT: 0,
      speed: 0,
      recSpeed: 0,
    }
    let raf = 0
    let failsafe = 0
    const t0 = performance.now()
    let disposeVideoListener: (() => void) | null = null

    // last-written values (avoid redundant style writes each frame)
    let lastK = -1
    let lastSpd = -1
    let lastNavScrolled = false
    let heroPaused = false
    let lastShot = 0
    let lastAnn = false
    let lastSettled = false
    let lastProg = -1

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
    }

    function computeUnits() {
      const de = document.documentElement
      st.vw = de.clientWidth
      st.vh = de.clientHeight
      st.port = st.vw <= st.vh
      st.land = !st.port && st.vh < 500
      st.hp = st.port || st.land || st.vw < 768

      st.u = st.land
        ? st.vh / 430
        : st.hp
          ? Math.min(st.vw / 430, 1.4)
          : Math.min(st.vw / 1440, st.vh / 960)

      applyModeClasses()
      const rs = root.style
      rs.setProperty('--u', String(st.u))

      // hero height (auto-grows with the copy on portrait / short screens)
      st.heroH = hero.clientHeight

      measureServices()
    }

    function measureServices() {
      st.stripW = strip.scrollWidth
      st.lettersW = letters.offsetWidth
      st.trackTop = track.getBoundingClientRect().top + window.scrollY
      const B = ((st.stripW + 0.45 * st.vw) / st.vw) * 1.1
      st.trackH = (1 + 1.6 + B) * st.vh
      track.style.height = `${st.trackH}px`
      measureCards()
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
        const w = 1.75 * st.vw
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
      // the annotation layer tracks the video box 1:1 so labels stay glued
      // to the footage across breakpoints
      vfx.style.left = video.style.left
      vfx.style.top = video.style.top
      vfx.style.width = video.style.width
      vfx.style.height = video.style.height
    }

    // ---------- entrance ----------
    const glitchKeyframes: Keyframe[] = [
      {
        opacity: 0,
        clipPath: 'inset(0 100% 0 0)',
        transform: 'translateX(-.05em)',
        textShadow: `-.12em 0 0 rgba(${ACCENT_RGB},.8), .07em 0 0 rgba(0,0,0,.4)`,
      },
      {
        opacity: 1,
        clipPath: 'inset(0 38% 0 0)',
        transform: 'translateX(.035em)',
        textShadow: `.09em 0 0 rgba(${ACCENT_RGB},.65), -.05em 0 0 rgba(0,0,0,.45)`,
      },
      {
        opacity: 0.8,
        clipPath: 'inset(0 0 0 0)',
        transform: 'translateX(-.018em)',
        textShadow: `-.045em 0 0 rgba(${ACCENT_RGB},.55), .025em 0 0 rgba(0,0,0,.35)`,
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
      const navLinks = navRef.current!.querySelectorAll('.lb-navlinks a, .lb-navlinks button')
      navLinks.forEach((a, i) => fadeUp(a, 8, 70 + i * 70))
      fadeUp(portalRef.current!, 8, 140)
      root.querySelectorAll('.lb-hchip').forEach((el, i) => fadeUp(el, 10, 1150 + i * 110))
      fadeUp(root.querySelector('.lb-overline')!, 10, 150)
      hlLines.forEach((ln, i) => glitch(ln, 260 + i * 130))
      fadeUp(root.querySelector('.lb-lede')!, 14, 900)
      fadeUp(root.querySelector('.lb-btns')!, 14, 1040)
      failsafe = window.setTimeout(() => root.classList.add('lb-anim-done'), 4000)
    }
    // ---------- hero video (real stock footage, muted looping bg) ----------
    heroVideo.muted = true
    if (reduced) heroVideo.pause()
    else heroVideo.play().catch(() => {})

    // ---------- statement sheet — replays on EVERY viewport entry ----------
    const ab = root.querySelector('.lb-ab')!
    const kicker = ab.querySelector('.lb-kicker')!
    const statementEls: Element[] = [kicker, ...bigLines, ph, intro]
    const counted = STATS.map(() => false)
    const countGen = STATS.map(() => 0)
    const stTimers: number[] = []

    function formatStat(s: (typeof STATS)[number], v: number) {
      if (s.fmt === 'pct') return `${v.toFixed(1)}%`
      const n = Math.round(v)
      return n >= 1000
        ? `${Math.floor(n / 1000)}\u2009${String(n % 1000).padStart(3, '0')}+`
        : `${n}+`
    }

    function runCount(i: number) {
      if (counted[i]) return
      counted[i] = true
      const s = STATS[i]
      if (s.fmt === 'static') return
      const el = nRefs.current[i]
      const gen = countGen[i]
      const t0c = performance.now()
      function tick(now: number) {
        if (gen !== countGen[i]) return
        const p = Math.min(1, (now - t0c) / 1600)
        const kv = 1 - Math.pow(1 - p, 3)
        el.textContent = formatStat(s, kv * s.target)
        if (p < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }

    function clearStTimers() {
      while (stTimers.length) window.clearTimeout(stTimers.pop())
    }

    function cancelAnims(el: Element) {
      el.getAnimations().forEach((a) => {
        try {
          a.cancel()
        } catch {
          /* noop */
        }
      })
    }

    function resetStatement() {
      clearStTimers()
      for (let i = 0; i < STATS.length; i++) countGen[i]++
      statementEls.forEach((el) => {
        cancelAnims(el)
        el.classList.add('lb-ent')
      })
      cancelAnims(phImg)
      liRefs.current.forEach((li, i) => {
        cancelAnims(li)
        cancelAnims(nRefs.current[i])
        li.classList.remove('lb-hair-run')
        li.style.setProperty('--lb-hl', '0')
        nRefs.current[i].classList.add('lb-ent')
        nRefs.current[i].textContent = STATS[i].zero
        counted[i] = false
      })
    }

    function playStatement() {
      if (reduced) {
        statementEls.forEach((el) => el.classList.remove('lb-ent'))
        liRefs.current.forEach((li, i) => {
          li.style.setProperty('--lb-hl', '1')
          nRefs.current[i].classList.remove('lb-ent')
          nRefs.current[i].textContent =
            STATS[i].fmt === 'static' ? STATS[i].zero : formatStat(STATS[i], STATS[i].target)
          counted[i] = true
        })
        return
      }
      fadeUp(kicker, 10, 0)
      bigLines.forEach((ln, i) => glitch(ln, 60 + i * 130))
      ph
        .animate(
          [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
          { duration: 1100, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' },
        )
        .onfinish = () => ph.classList.remove('lb-ent')
      phImg.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], {
        duration: 1600,
        easing: 'cubic-bezier(.2,.7,.2,1)',
        fill: 'backwards',
      })
      fadeUp(intro, 14, 250, 900)
      liRefs.current.forEach((li, i) => {
        stTimers.push(
          window.setTimeout(() => {
            li.animate(
              [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
              { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' },
            )
            glitch(nRefs.current[i], 60)
            li.classList.add('lb-hair-run')
            requestAnimationFrame(() => li.style.setProperty('--lb-hl', '1'))
            runCount(i)
          }, 140 + i * 110),
        )
      })
    }

    const ioIn = new IntersectionObserver(
      (entries) => {
        for (const en of entries) if (en.isIntersecting) playStatement()
      },
      { threshold: 0, rootMargin: '0px 0px -12% 0px' },
    )
    const ioOut = new IntersectionObserver(
      (entries) => {
        for (const en of entries) if (!en.isIntersecting) resetStatement()
      },
      { threshold: 0, rootMargin: '90px 0px 90px 0px' },
    )
    ioIn.observe(ab)
    ioOut.observe(ab)

    // footer reveals (statement-sheet items are handled by the replay observers)
    const fents = Array.from(root.querySelectorAll<HTMLElement>('.lb-fent')).filter(
      (el) => !ab.contains(el),
    )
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

    // ---------- frame loop ----------
    function update(now: number) {
      const t = (now - t0) / 1000
      const scrollY = window.scrollY
      const vh = st.vh
      const vw = st.vw

      // navbar glass state (quantized boolean write)
      const scrolled = scrollY > 28
      if (scrolled !== lastNavScrolled) {
        lastNavScrolled = scrolled
        navRef.current?.classList.toggle('lb-scrolled', scrolled)
      }

      // hero progress. In-flow hero: k ramps 0 → 1 across the first 72% of
      // the hero's exit. The copy drifts up and dissolves as ONE composited
      // unit — transform/opacity writes only. Per-line text-shadow / clip-path
      // glitching was removed: those forced full glyph repaints of the huge
      // headline on every scrolled frame, which is exactly what made scrolling
      // feel stuck. The compositor now owns the whole effect — butter smooth.
      const k = clamp01(scrollY / (st.heroH * 0.72))
      const kQ = Math.round(k * 200) / 200
      if (kQ !== lastK) {
        lastK = kQ
        const copy = copyRef.current!
        copy.style.opacity = String(1 - 0.55 * kQ)
        copy.style.transform = `translate3d(0,${-70 * kQ}px,0)`
      }

      // hero video power (pause once the hero has fully left the viewport)
      const behind = scrollY > st.heroH + vh * 0.35
      if (behind !== heroPaused) {
        heroPaused = behind
        if (behind) heroVideo.pause()
        else if (!reduced) heroVideo.play().catch(() => {})
      }

      // services scrub (skipped entirely while the scene is out of view)
      const trackTop = st.trackTop
      const A = 1.6
      const trackInView =
        scrollY + vh > trackTop - 0.25 * vh && scrollY < trackTop + st.trackH + 0.25 * vh
      // progress hairline parks itself while the scene is off-screen
      if (!trackInView && lastProg !== -1) {
        lastProg = -1
        sprog.style.transform = 'scaleX(0)'
      }

      // aesthetic labeling: cheap class toggles — shot detection follows the
      // (lerped) video time, the master switch gates the whole annotation layer
      const Bv0 = ((st.stripW + 0.45 * vw) / vw) * 1.1
      const qAnn = clamp01((scrollY - trackTop) / (A * vh))
      const rAnn = clamp01((scrollY - trackTop - A * vh) / (Bv0 * vh))
      const annOn = trackInView && qAnn > 0.015 && rAnn < 0.045
      if (annOn !== lastAnn) {
        lastAnn = annOn
        root.classList.toggle('lb-ann', annOn)
      }
      if (trackInView) {
        const shot = st.cur < 1.15 ? 1 : st.cur < 3.3 ? 2 : 3
        if (shot !== lastShot) {
          lastShot = shot
          root.classList.toggle('lb-sh1', shot === 1)
          root.classList.toggle('lb-sh2', shot === 2)
          root.classList.toggle('lb-sh3', shot === 3)
        }
      }
      if (!trackInView) return

      const q = qAnn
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
      if (settled !== lastSettled) {
        lastSettled = settled
        root.classList.toggle('lb-ph1', settled)
      }

      const target = q * (st.dur - 1 / 48)
      // frame-rate independent smoothing with a catch-up gear after fast flicks
      const dtf = Math.min(100, Math.max(1, now - (st.frameT || now)))
      st.frameT = now
      const lag = Math.abs(target - st.cur)
      const smF = lag > 0.55 ? 0.36 : 0.24
      const sm = 1 - Math.pow(1 - smF, dtf / 16.67)
      st.cur += (target - st.cur) * (reduced ? 1 : sm)
      // quantized seeks: land only on the footage's 30fps frame grid and only
      // when the decoder is idle — no seek-thrash, steady filmic steps
      const tQ = Math.round(st.cur * 30) / 30
      if (tQ !== st.lastSeek && !video.seeking && video.readyState >= 1) {
        st.lastSeek = tQ
        video.currentTime = Math.max(0, Math.min(st.dur - 0.001, tQ))
      }

      const Bv = Bv0
      const r = rAnn
      // the giant letters pre-drift during the approach so something is always
      // in motion; the strip stays parked (its white headline would be invisible
      // on the white footage and its amber accent would clip at the edge)
      const stripX = vw - r * (st.stripW + 0.45 * vw)
      strip.style.transform = `translate3d(${stripX}px,0,0)`
      const lettersX = vw - q * 0.2 * vw - r * (st.lettersW + vw)
      letters.style.transform = `translate3d(${lettersX}px,0,0)`

      // scrub progress hairline (transform-only, quantized writes)
      const pQ = Math.round(q * 200) / 200
      if (pQ !== lastProg) {
        lastProg = pQ
        sprog.style.transform = `scaleX(${pQ})`
      }

      // card text sweep (cached offsets, quantized, skipped off-screen)
      cardRefs.current.forEach((_, i) => {
        const left = stripX + cardOffsets[i]
        if (left > vw + 40 || left + cardWidths[i] < -40) return
        const sPct = Math.max(-40, Math.min(160, ((0.98 - left / vw) / 0.3) * 100))
        const sQ = Math.round(sPct / 3) * 3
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
      ioIn.disconnect()
      ioOut.disconnect()
      ioF?.disconnect()
      clearStTimers()
      if (rec) delete window.__recTime
    }
  }, [navigate])

  // ---- JSX ----
  return (
    <div id="lb-root" ref={rootRef}>
      <style dangerouslySetInnerHTML={{ __html: LB_CSS }} />
      <p className="lb-sr">
        LaneBook runs quoting, carrier tendering, live GPS tracking and proof of delivery as one
        auditable freight network. The hero plays real daylight drone footage of semi trucks
        running a green highway.
      </p>

      {/* fixed glass navbar */}
      <header className="lb-nav" ref={navRef}>
        <a className="lb-navlogo lb-ent" href="#top" ref={logoRef} aria-label="LaneBook home">
          <LaneBookLogo height={40} tone="bright" />
        </a>
        <nav className="lb-navlinks" aria-label="Primary">
          <a href="#about">About</a>
          <a href="#services">Services</a>
          <button type="button" onClick={openCarrier}>
            Carriers
          </button>
          <a href="#contact">Contact</a>
        </nav>
        <div className="lb-navcta">
          <button type="button" className="lb-navlogin lb-ent" ref={portalRef} onClick={enterPortal}>
            Portal login
          </button>
          <button
            type="button"
            className={`lb-burger${menuOpen ? ' lb-open' : ''}`}
            aria-expanded={menuOpen}
            aria-controls="lb-mmenu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      {/* mobile menu */}
      <div id="lb-mmenu" className={`lb-mmenu${menuOpen ? ' lb-open' : ''}`} aria-hidden={!menuOpen}>
        <nav aria-label="Mobile primary">
          <a
            className="lb-mlink"
            href="#about"
            style={{ transitionDelay: menuOpen ? '90ms' : '0ms' }}
            onClick={() => setMenuOpen(false)}
          >
            <span>About</span>
            <span className="lb-midx">01</span>
          </a>
          <a
            className="lb-mlink"
            href="#services"
            style={{ transitionDelay: menuOpen ? '150ms' : '0ms' }}
            onClick={() => setMenuOpen(false)}
          >
            <span>Services</span>
            <span className="lb-midx">02</span>
          </a>
          <button
            type="button"
            className="lb-mlink"
            style={{ transitionDelay: menuOpen ? '210ms' : '0ms' }}
            onClick={() => {
              setMenuOpen(false)
              openCarrier()
            }}
          >
            <span>Carriers</span>
            <span className="lb-midx">03</span>
          </button>
          <a
            className="lb-mlink"
            href="#contact"
            style={{ transitionDelay: menuOpen ? '270ms' : '0ms' }}
            onClick={() => setMenuOpen(false)}
          >
            <span>Contact</span>
            <span className="lb-midx">04</span>
          </a>
        </nav>
        <div className="lb-mcta">
          <button
            type="button"
            className="lb-pill lb-fill"
            onClick={() => {
              setMenuOpen(false)
              enterPortal()
            }}
          >
            Portal login
          </button>
          <button
            type="button"
            className="lb-pill lb-ghost"
            onClick={() => {
              setMenuOpen(false)
              openCarrier()
            }}
          >
            Become a carrier
          </button>
        </div>
      </div>

      <div className="lb-hwrap">
        <section className="lb-hero" id="top" ref={heroRef}>
          <video
            className="lb-hvideo"
            ref={heroVideoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster="/videos/hero-poster.jpg"
            aria-hidden="true"
          >
            <source src="/videos/hero-day.mp4" type="video/mp4" />
            <source
              src="https://assets.mixkit.co/videos/44284/44284-720.mp4"
              type="video/mp4"
            />
          </video>
          <div className="lb-hshade" aria-hidden="true" />
          {/* aesthetic labeling — mono HUD tags + hairline doodles over the footage */}
          <div className="lb-hfx" aria-hidden="true">
            <svg viewBox="0 0 1440 900" preserveAspectRatio="none" focusable="false" className="hfx-m">
              {/* registration plus-marks */}
              <path className="h-cross" d="M148 150 h30 M163 135 v30" />
              <path className="h-cross" d="M552 764 h30 M567 749 v30" />
              {/* framing brackets around the route corridor */}
              <path className="h-brk" d="M1148 176 V142 H1184" />
              <path className="h-brk" d="M1388 668 V704 H1352" />
              {/* route — pickup to pod, dashed with interval ticks */}
              <path className="h-route" d="M1268 236 V582" />
              <path className="h-route" d="M1261 582 L1268 594 L1275 582" />
              <circle cx="1268" cy="236" r="4.5" />
              <circle className="h-open" cx="1268" cy="594" r="4.5" />
              <path className="h-dim" d="M1259 328 H1277 M1259 415 H1277 M1259 502 H1277" />
            </svg>

            {/* live HUD — top right */}
            <div className="lb-hal" style={{ right: '4.5%', top: 'max(88px, 12.5%)', animationDelay: '1.55s' }}>
              <p className="lb-halt">
                <span className="lb-huddot" />
                LIVE — M2 MOTORWAY
              </p>
              <p className="lb-hald">CAM 07 · 31.52°N 74.35°E</p>
            </div>

            {/* route waypoints */}
            <div className="lb-hal lb-right hfx-m" style={{ right: '14%', top: '22.5%', animationDelay: '1.7s' }}>
              <p className="lb-halt">
                <i>01</i>PICKUP — LHE GATE 08:12
              </p>
              <p className="lb-hald">Sealed · BOL on file</p>
            </div>
            <div className="lb-hal lb-right hfx-m" style={{ right: '14%', top: '64.5%', animationDelay: '1.85s' }}>
              <p className="lb-halt">
                <i>02</i>POD SIGNED — ISB 15:47
              </p>
              <p className="lb-hald">Geofence · 14:32 UTC</p>
            </div>

            {/* rolling stock tag — bottom right, above the chips */}
            <div className="lb-hal lb-right hfx-m" style={{ right: '4.5%', bottom: '92px', animationDelay: '2s' }}>
              <p className="lb-halt">
                <i>TRK 14-B</i>GPS LOCKED
              </p>
              <p className="lb-hald">62 km/h · Lane 2 · Axles 3</p>
            </div>
          </div>
          <div className="lb-hinner">
            <div className="lb-hcopy" ref={copyRef}>
              <p className="lb-overline lb-ent">One network. One record.</p>
              <h1 className="lb-hl">
                {['BOOK IT.', 'TRACK IT.', 'PROVE IT.'].map((line, i) => (
                  <span
                    key={line}
                    className="lb-ln lb-ent"
                    ref={(el) => {
                      if (el) hlLinesRef.current[i] = el
                    }}
                  >
                    {i === 2 ? <span className="lb-accentw">{line}</span> : line}
                  </span>
                ))}
              </h1>
              <p className="lb-lede lb-ent">
                Quotes, carrier tendering, live GPS tracking and signed proof of delivery — on one
                auditable record, from pickup to drop-off.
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
          <ul className="lb-hchips" aria-label="LaneBook highlights">
            <li className="lb-hchip lb-ent">2,500+ shipments / mo</li>
            <li className="lb-hchip lb-ent">98.2% on-time delivery</li>
            <li className="lb-hchip lb-ent">24/7 live GPS tracking</li>
          </ul>
        </section>
      </div>

      <section className="lb-stats" id="about" aria-label="About LaneBook">
        <div className="lb-ab">
          <div className="lb-abwm" aria-hidden="true">
            ONE&nbsp;RECORD
          </div>
          <p className="lb-kicker lb-ent lb-fent">The LaneBook standard</p>
          <h2 className="lb-big">
            <span
              className="lb-ln2 lb-ent"
              ref={(el) => {
                if (el) bigLinesRef.current[0] = el
              }}
            >
              {'WE MOVE FREIGHT.'}
            </span>
            <span
              className="lb-ln2 lb-ent"
              ref={(el) => {
                if (el) bigLinesRef.current[1] = el
              }}
            >
              WE OWN <span className="lb-outcome">THE OUTCOME.</span>
            </span>
          </h2>
          <div className="lb-abrow">
            <div className="lb-abmedia">
              <div className="lb-ph lb-ent" ref={phRef}>
                <i ref={phImgRef} role="img" aria-label="Aerial view of a container port" />
              </div>
              <p className="lb-phcap">Port of Santos — one network, always moving</p>
            </div>
            <div className="lb-intro lb-ent" ref={introRef}>
              <p className="lb-leadline">
                With <span className="lb-amber">every step on one record</span>, your freight
                moves the way your business demands.
              </p>
              <p className="lb-body">
                From quote to carrier tender, GPS ping to signed proof of delivery, we bring
                together global lanes, local carriers and technology-driven workflows to keep
                your cargo moving.
              </p>
              <div className="lb-links">
                <a href="#services">Our services</a>
                <a href="#top">Our network</a>
              </div>
            </div>
          </div>
          <div className="lb-statmeta">
            <span>LaneBook in numbers</span>
            <span className="lb-smtag">The network at a glance</span>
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
          {/* aesthetic labeling — editorial annotations + doodles over the footage */}
          <div className="lb-vfx" ref={vfxRef} aria-hidden="true">
            <svg viewBox="0 0 1920 1080" preserveAspectRatio="none" focusable="false">
              {/* registration plus-marks */}
              <path d="M204 284 h34 M221 267 v34" />
              <path d="M1651 216 h34 M1668 199 v34" />
              <path d="M885 534 h34 M902 517 v34" />
              <path d="M414 128 h30 M429 113 v30" />
              <path d="M1786 700 h30 M1801 685 v30" />
              {/* shot 01 — stacker */}
              <ellipse className="lb-elc" cx="1150" cy="380" rx="152" ry="132" />
              <g className="lb-draw dw-a2">
                <path d="M1272 168 V212" pathLength="1" />
              </g>
              <circle className="dt-a2" cx="1272" cy="222" r="6" />
              <g className="lb-draw dw-a4">
                <path d="M372 588 H436 L512 642" pathLength="1" />
              </g>
              <circle className="dt-a4" cx="522" cy="650" r="6" />
              <g className="lb-draw dw-a7">
                <path d="M1345 268 H1288" pathLength="1" />
              </g>
              <circle className="dt-a7" cx="1280" cy="268" r="6" />
              <g className="lb-draw dw-a8">
                <path d="M1010 662 H1178" pathLength="1" />
              </g>
              <circle className="dt-a8" cx="1186" cy="662" r="6" />
              {/* shot 02 — transload */}
              <g className="lb-draw dw-b5">
                <path d="M1680 168 V548" pathLength="1" />
              </g>
              <circle className="dt-b5" cx="1680" cy="560" r="6" />
              <path className="lb-ambdash" d="M265 498 V786" />
              <circle className="dt-b6" cx="265" cy="800" r="6" />
              <g className="lb-draw dw-b7">
                <path d="M940 134 V206" pathLength="1" />
              </g>
              <circle className="dt-b7" cx="940" cy="216" r="6" />
              <g className="lb-draw dw-b8">
                <path d="M420 660 H556" pathLength="1" />
              </g>
              <circle className="dt-b8" cx="566" cy="660" r="6" />
              {/* shot 03 — road leg */}
              <g className="lb-draw dw-c7">
                <path d="M806 190 V276" pathLength="1" />
              </g>
              <circle className="dt-c7" cx="806" cy="288" r="6" />
              <g className="lb-draw dw-c8">
                <path d="M1270 352 H1716" pathLength="1" />
              </g>
              <g className="lb-draw dw-c8h">
                <path d="M1692 338 L1716 352 L1692 366" pathLength="1" />
              </g>
              <g className="lb-draw dw-c10">
                <path d="M1720 262 V322" pathLength="1" />
              </g>
              <circle className="dt-c10" cx="1720" cy="330" r="6" />
            </svg>

            {/* shot 01 — reach stacker */}
            <div className="lb-al al-a2" style={{ left: '66.4%', top: '8.5%' }}>
              <p className="lb-alt">
                <i>01</i>LIFT 26.5 T — 40&#39; HC
              </p>
              <p className="lb-ald">Payload 26,500 kg · Tare 3,880</p>
            </div>
            <div className="lb-al al-a4" style={{ left: '10%', top: '47%' }}>
              <p className="lb-alt">
                <i>02</i>RS-45 STACKER
              </p>
              <p className="lb-ald">Max lift 45,000 kg</p>
            </div>
            <div className="lb-al al-a7" style={{ left: '71%', top: '18%' }}>
              <p className="lb-alt">
                <i>03</i>SPREADER LOCKED
              </p>
              <p className="lb-ald">Twistlock ×4 · auto</p>
            </div>
            <div className="lb-al al-a8" style={{ left: '39.5%', top: '59%' }}>
              <p className="lb-alt">
                <i>04</i>ROW B — SLOT 07
              </p>
              <p className="lb-ald">40&#39; HC · grounded</p>
            </div>

            {/* shot 02 — transload */}
            <div className="lb-al lb-right al-b5" style={{ right: '10%', top: '8.5%' }}>
              <p className="lb-alt">
                <i>05</i>HANDOFF — ROAD LEG
              </p>
              <p className="lb-ald">Chassis 40&#39; · 3 axle · Slot 07</p>
            </div>
            <div className="lb-al al-b6" style={{ left: '10%', top: '44.5%' }}>
              <p className="lb-alt">
                <i>06</i>40&#39; CHASSIS
              </p>
              <p className="lb-ald">3 axle — slide tandem</p>
            </div>
            <div className="lb-al al-b7" style={{ left: '46%', top: '9%' }}>
              <p className="lb-alt">
                <i>07</i>TWIN-PICK READY
              </p>
              <p className="lb-ald">Spreader 40&#39; · mode auto</p>
            </div>
            <div className="lb-al al-b8" style={{ left: '10%', top: '60%' }}>
              <p className="lb-alt">
                <i>08</i>YARD TCP — GREEN
              </p>
              <p className="lb-ald">Chassis swap · 12 min</p>
            </div>

            {/* shot 03 — road leg */}
            <div className="lb-al al-c7" style={{ left: '31.5%', top: '11%' }}>
              <p className="lb-alt">
                <i>09</i>GATE-OUT — 04:12 UTC
              </p>
              <p className="lb-ald">Manifest LB-2841 · POD pending</p>
            </div>
            <div className="lb-al al-c8" style={{ left: '66%', top: '26.5%' }}>
              <p className="lb-alt">
                <i>10</i>NEXT LEG — POD AT DOOR
              </p>
            </div>
            <div className="lb-al lb-white al-c9" style={{ left: '28%', top: '92.5%' }}>
              <p className="lb-alt">
                <i>11</i>GROSS 36,410 KG — LEGAL
              </p>
              <p className="lb-ald">5 axles · weighbridge ticket</p>
            </div>
            <div className="lb-al al-c10 lb-right" style={{ right: '6%', top: '20%' }}>
              <p className="lb-alt">
                <i>12</i>TRK 14-B — M2 BOUND
              </p>
              <p className="lb-ald">Toll lane 2 · FastTag</p>
            </div>
          </div>

          {/* scene chrome — viewport-pinned HUD, corners, manifest + progress */}
          <div className="lb-ui" aria-hidden="true">
            <i className="lb-corner c-tl" />
            <i className="lb-corner c-tr" />
            <i className="lb-corner c-bl" />
            <i className="lb-corner c-br" />
            <div className="lb-al al-hud" style={{ left: '4.5%', top: '9.5%' }}>
              <p className="lb-alt">
                <span className="lb-huddot" />
                LIVE — GT-4 TERMINAL
              </p>
              <p className="lb-ald">
                <span className="lb-seq lb-seq1">SEQ 01 — STACKING</span>
                <span className="lb-seq lb-seq2">SEQ 02 — TRANSLOAD</span>
                <span className="lb-seq lb-seq3">SEQ 03 — ROAD LEG</span>
              </p>
            </div>
            <div className="lb-al lb-white al-fl" style={{ left: '4.5%', bottom: '12%' }}>
              <p className="lb-alt">
                <i>YD</i>YARD GRID — ROW B / 04
              </p>
              <p className="lb-ald">Every slot on record</p>
            </div>
            <div className="lb-al lb-white lb-right al-man" style={{ right: '4%', bottom: '20px' }}>
              <svg className="lb-bcode" viewBox="0 0 120 34" focusable="false">
                <path d="M4 0V34M12 0V34M16 0V34M26 0V34M34 0V34M44 0V34M48 0V34M58 0V34M62 0V34M72 0V34M82 0V34M86 0V34M96 0V34M106 0V34M110 0V34M116 0V34" />
              </svg>
              <p className="lb-alt">
                <i>LB</i>MANIFEST LB-2841
              </p>
              <p className="lb-ald">8 units · seal intact</p>
            </div>
          </div>
          <div className="lb-sprog" aria-hidden="true">
            <i ref={sprogRef} />
          </div>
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
            <LaneBookLogo height={44} tone="bright" />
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
