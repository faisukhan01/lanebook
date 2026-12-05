'use client'

/*
 * LaneBook brand mark — a semi rig hauling a hardcover book down the lane.
 *
 * The trailer IS the book: amber hardcover with a bound spine on the left,
 * a page block on the fore-edge and a bookmark ribbon — and the live route
 * lane (origin → destination) is drawn straight across the cover. One look
 * says "Lane Book" without a single letter.
 *
 * Pure SVG + CSS keyframes (zero JS per frame, GPU-composited):
 *  - rotating wheel rims + road dashes running under the rig (it drives)
 *  - an animated route lane flowing across the book cover
 *  - speed streaks trailing the trailer
 *  - a sheen sweep across the cover (the "video" moment)
 *  - a gently swaying bookmark ribbon
 *  - subtle suspension bob, ground shadow and headlight pulse
 *
 * tone="ink"    → for light backgrounds
 * tone="bright" → for dark backgrounds (navbar, footer, portal chrome)
 * animated={false} → static mark
 * word → legacy wordmark option (brand now ships mark-only)
 */

import { memo, useId } from 'react'

export interface LaneBookLogoProps {
  /** fixed pixel height of the vehicle mark (default 40) */
  height?: number
  /** stretch the mark to 100% of the parent width (height follows) */
  fill?: boolean
  /** ink = on light backgrounds, bright = on dark backgrounds */
  tone?: 'ink' | 'bright'
  /** ambient driving loop; set false for static app chrome */
  animated?: boolean
  /** render the LANEBOOK wordmark next to the mark */
  word?: boolean
  wordFont?: 'anton' | 'sans'
  className?: string
}

const MARK_RATIO = 188 / 66

const LOGO_CSS = `
.lblg{display:inline-flex;align-items:center;line-height:1}
.lblg svg{display:block}
.lblg-word{white-space:nowrap;text-transform:uppercase;transform:translateY(.03em)}
.lblg[data-tone="bright"] .lblg-word{color:#ffffff}
.lblg[data-tone="ink"] .lblg-word{color:currentColor}
.lblg[data-font="anton"] .lblg-word{font-family:var(--font-display),Impact,'Arial Narrow',sans-serif;font-weight:600;letter-spacing:.06em}
.lblg[data-font="sans"] .lblg-word{font-family:var(--font-body),system-ui,sans-serif;font-weight:800;letter-spacing:.035em}
.lblg-word .lblg-w2{color:var(--lblg-accent,#f59e0b)}
.lblg-rim{transform-box:fill-box;transform-origin:center;animation:lblg-spin .8s linear infinite}
.lblg-road{animation:lblg-road .58s linear infinite}
.lblg-route{animation:lblg-route .8s linear infinite}
.lblg-streak{animation:lblg-streak 1.15s cubic-bezier(.3,.6,.4,1) infinite}
.lblg-streak.s2{animation-delay:.26s}
.lblg-streak.s3{animation-delay:.52s}
.lblg-sweep{animation:lblg-sweep 4.4s cubic-bezier(.45,0,.25,1) infinite}
.lblg-truck{animation:lblg-bob 1.7s ease-in-out infinite}
.lblg-shadow{transform-box:fill-box;transform-origin:center;animation:lblg-shadow 1.7s ease-in-out infinite}
.lblg-beam{animation:lblg-beam 1.7s ease-in-out infinite}
.lblg-ribbon{transform-box:fill-box;transform-origin:50% 0;animation:lblg-sway 2.8s ease-in-out infinite}
@keyframes lblg-spin{to{transform:rotate(360deg)}}
@keyframes lblg-sway{0%,100%{transform:rotate(-2.4deg)}50%{transform:rotate(3deg)}}
@keyframes lblg-road{to{stroke-dashoffset:52}}
@keyframes lblg-route{to{stroke-dashoffset:-14.8}}
@keyframes lblg-streak{0%{opacity:0;transform:translateX(9px)}28%{opacity:.8}100%{opacity:0;transform:translateX(-16px)}}
@keyframes lblg-sweep{0%{transform:translateX(-64px) skewX(-12deg)}52%,100%{transform:translateX(122px) skewX(-12deg)}}
@keyframes lblg-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-.9px)}}
@keyframes lblg-shadow{0%,100%{transform:scaleX(1);opacity:.5}50%{transform:scaleX(.965);opacity:.34}}
@keyframes lblg-beam{0%,100%{opacity:.3}50%{opacity:.95}}
.lblg[data-static="true"] *{animation:none!important}
@media (prefers-reduced-motion:reduce){.lblg *{animation:none!important}}
`

function Mark({ uid, tone, fillMode }: { uid: string; tone: 'ink' | 'bright'; fillMode?: boolean }) {
  const roadLine = tone === 'ink' ? 'rgba(17,17,17,.22)' : 'rgba(255,255,255,.22)'
  const dash = tone === 'ink' ? '#f59e0b' : '#fbbf24'
  const streak = tone === 'ink' ? '#111111' : '#ffffff'
  return (
    <svg
      viewBox="0 0 188 66"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      style={fillMode ? { width: '100%', height: 'auto', display: 'block' } : { width: '100%', height: '100%', display: 'block' }}
    >
      <defs>
        <linearGradient id={`${uid}tr`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset=".55" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id={`${uid}cab`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d97706" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`${uid}sheen`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset=".5" stopColor="#ffffff" stopOpacity=".5" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${uid}glow`}>
          <stop offset="0" stopColor="#f59e0b" stopOpacity=".3" />
          <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${uid}clip`}>
          <rect x="36" y="8" width="84" height="38" rx="4" />
        </clipPath>
      </defs>

      {/* speed streaks */}
      <line className="lblg-streak" x1="4" y1="15" x2="26" y2="15" stroke={streak} strokeWidth="2.6" strokeLinecap="round" opacity="0" />
      <line className="lblg-streak s2" x1="1" y1="25" x2="21" y2="25" stroke={streak} strokeWidth="2.6" strokeLinecap="round" opacity="0" />
      <line className="lblg-streak s3" x1="6" y1="35" x2="28" y2="35" stroke={streak} strokeWidth="2.6" strokeLinecap="round" opacity="0" />

      {/* glow + shadow under the rig */}
      <ellipse cx="99" cy="57" rx="68" ry="6.5" fill={`url(#${uid}glow)`} />
      <ellipse className="lblg-shadow" cx="99" cy="58" rx="60" ry="2.6" fill="#1c1917" opacity=".4" />

      <g className="lblg-truck">
        {/* trailer — the "book": amber hardcover, bound spine, page block, bookmark */}
        <rect x="36" y="8" width="84" height="38" rx="4" fill={`url(#${uid}tr)`} stroke="#b45309" strokeWidth="1" />
        <g clipPath={`url(#${uid}clip)`}>
          {/* bound spine */}
          <rect x="36" y="8" width="10.5" height="38" fill={`url(#${uid}cab)`} />
          <line x1="47.5" y1="9" x2="47.5" y2="45" stroke="#7c2d12" strokeOpacity=".55" strokeWidth="1.3" />
          <line x1="50" y1="9" x2="50" y2="45" stroke="#7c2d12" strokeOpacity=".28" strokeWidth="1.1" />
          {/* bookmark ribbon (gently swaying) */}
          <path className="lblg-ribbon" d="M58.5 8h8.4v16l-4.2-3.6-4.2 3.6Z" fill="#c2410c" />
          <path className="lblg-ribbon" d="M58.5 8h8.4v2.6h-8.4Z" fill="#9a3412" />
          {/* page block on the fore-edge */}
          <rect x="112.5" y="11.5" width="7" height="31" rx="2" fill="#ffedd5" />
          <path d="M114.9 12.5v28.5M117 12.5v28.5M119 12.5v28.5" stroke="#f0be74" strokeWidth="1" opacity=".75" fill="none" />
          {/* sheen sweep */}
          <rect className="lblg-sweep" x="58" y="2" width="28" height="52" fill={`url(#${uid}sheen)`} />
        </g>
        {/* route lane: origin dot -> flowing dashes -> destination marker */}
        <line
          className="lblg-route"
          x1="60"
          y1="27"
          x2="101"
          y2="27"
          stroke="#ffffff"
          strokeWidth="1.7"
          strokeDasharray="4.2 3.2"
          strokeLinecap="round"
          opacity=".92"
        />
        <circle cx="56" cy="27" r="2.7" fill="#ffffff" opacity=".95" />
        <circle cx="107" cy="27" r="3.4" fill="#ffffff" />
        <circle cx="107" cy="27" r="1.5" fill="#d97706" />

        {/* chassis */}
        <line x1="44" y1="46.4" x2="160" y2="46.4" stroke="#292524" strokeWidth="3.2" strokeLinecap="round" />

        {/* cab */}
        <path
          d="M124 46V21q0-4 4-4h16.5q14.5 0 19 12.5L166 36v10Z"
          fill={`url(#${uid}cab)`}
          stroke="#92400e"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path d="M128 21h15.5q10.8 0 14.9 10.4l1.3 3.6H128Z" fill="#fff7ed" opacity=".92" />
        <path d="M149 39.5h9.5M149 43h9.5" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <circle className="lblg-beam" cx="163" cy="43" r="2.1" fill="#fde68a" />
      </g>

      {/* wheels */}
      {[54, 70, 141].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="50" r="8.6" fill="#1c1917" />
          <circle cx={cx} cy="50" r="7.7" fill="none" stroke="#0c0a09" strokeWidth="1.2" />
          <g className="lblg-rim">
            <circle cx={cx} cy="50" r="4.9" fill="#f59e0b" />
            <path
              d={`M${cx - 3.3} 50H${cx + 3.3}M${cx} 46.7v6.6M${cx - 2.3} 47.7l4.6 4.6M${cx - 2.3} 52.3l4.6-4.6`}
              stroke="#7c2d12"
              strokeWidth="1.4"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={cx} cy="50" r="1.5" fill="#7c2d12" />
          </g>
        </g>
      ))}

      {/* road */}
      <line x1="0" y1="60" x2="188" y2="60" stroke={roadLine} strokeWidth="1.4" />
      <line
        className="lblg-road"
        x1="0"
        y1="60"
        x2="188"
        y2="60"
        stroke={dash}
        strokeWidth="2.8"
        strokeDasharray="10 16"
        strokeLinecap="round"
        opacity=".85"
      />
    </svg>
  )
}

export const LaneBookLogo = memo(function LaneBookLogo({
  height = 40,
  fill = false,
  tone = 'ink',
  animated = true,
  word = false,
  wordFont = 'anton',
  className,
}: LaneBookLogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const wordSize = height * 0.56

  if (fill) {
    return (
      <span
        className={className ? `lblg ${className}` : 'lblg'}
        data-static={animated ? undefined : 'true'}
        data-font={wordFont}
        data-tone={tone}
        role="img"
        aria-label="LaneBook"
        style={{ display: 'block', width: '100%' }}
      >
        <style dangerouslySetInnerHTML={{ __html: LOGO_CSS }} />
        <Mark uid={uid} tone={tone} fillMode />
      </span>
    )
  }

  return (
    <span
      className={className ? `lblg ${className}` : 'lblg'}
      data-static={animated ? undefined : 'true'}
      data-font={wordFont}
      data-tone={tone}
      role="img"
      aria-label="LaneBook"
      style={{ gap: height * 0.16, ['--lblg-accent' as string]: '#f59e0b' }}
    >
      <style dangerouslySetInnerHTML={{ __html: LOGO_CSS }} />
      <span style={{ display: 'block', height, width: height * MARK_RATIO }} aria-hidden="true">
        <Mark uid={uid} tone={tone} />
      </span>
      {word && (
        <span className="lblg-word" style={{ fontSize: wordSize }} aria-hidden="true">
          LANE<span className="lblg-w2">BOOK</span>
        </span>
      )}
    </span>
  )
})
