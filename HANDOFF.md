# Lanebook — Agent Handoff & Project Context

> **Purpose:** this file lets any agent (or human) resume work instantly.
> Update it at the end of every working session, before pushing.

---

## 1. Project snapshot (always read this first)

- **What:** Lanebook TMS — freight operations platform (customer portal, carrier portal, ops console) covering quote → booking → rate confirmation → GPS tracking → POD, with an in-house workflow engine replacing n8n and HMAC-signed webhook pipelines.
- **Why:** Faisal Arslan Khan (owner) listed this on his CV and is job-hunting; it doubles as a sellable product for logistics companies. Priority order: (1) make it demoable for interviews/clients, (2) professional code quality, (3) full CV-bullet coverage.
- **Repo:** `github.com/faisukhan01/lanebook` (main branch). Sandbox working copy: `/home/z/my-project`.
- **Stack:** Next.js 16 App Router + TypeScript (single app: SPA portals + REST API `/api/v1/*`), Prisma 6 → **Neon PostgreSQL** (pooled runtime URL + direct migration URL), Tailwind 4 + shadcn/ui, TanStack Query + Zustand, jose (JWT) + bcryptjs.
- **AI:** use z-ai-web-dev-sdk for LLM calls (document extraction, Slice 4) — backend only. Three provider modes in `src/lib/ai/extract.ts` (first match wins): (a) **generic OpenAI-compatible** — `AI_API_KEY` + `AI_BASE_URL` (+ `AI_MODEL`, defaults `gemini-2.5-flash` on Gemini bases) → direct `/chat/completions` call; supports ANY vendor, exists for the 100% free tier path (e.g. Google AI Studio key), takes precedence over ZAI_*; (b) **Z.AI open-platform key** — `ZAI_API_KEY` alone → `https://api.z.ai/api/paas/v4` with vision model `glm-4.5v` (override base/model via `ZAI_BASE_URL`/`ZAI_MODEL`); (c) **SDK config-file chain** (sandbox `.z-ai-config`) when no explicit key env is set; `ZAI_API_KEY`+`ZAI_TOKEN`+`ZAI_BASE_URL` together route through the SDK (internal-gateway style, Bearer + X-Token).

## 2. Critical environment facts (do not rediscover the hard way)

1. **The sandbox shell exports a global `DATABASE_URL` (sqlite) that shadows `.env`.** Prisma CLI overrides it, runtime processes don't. `src/lib/env.ts` (`ensureDatabaseEnv()`) fixes this — it is imported by `src/lib/db.ts` and `prisma/seed.ts`. Do not remove it. Standalone `bun` scripts must `import '../src/lib/env'` before importing Prisma.
2. **Credentials are RESTORED (re-restored this session after another sandbox wipe).** `.env` now contains: `DATABASE_URL` (pooled host), `DIRECT_URL` (direct host), `JWT_SECRET` (regenerated — old sessions invalidated), `WEBHOOK_SIGNING_SECRET`, `DEMO_RECEIVER_SECRET`. Owner's GitHub token is embedded in the git remote. Do not commit `.env`. If `.env` ever regresses to a single `DATABASE_URL=file:...` line, rewrite all five keys (see §6 secret defaults in `src/lib/webhooks/signing.ts` + `mini-services/gps-simulator/index.ts`).
3. **UI constraint:** the user's preview only serves `/` — the SPA in `src/app/page.tsx` now starts at a **public landing page** (`page: 'landing'`, `LandingPage` component) with PORTAL LOGIN / GET A QUOTE CTAs switching to `page: 'login'`; logged-out users can also reach the carrier application (login screen → "Haul with Lanebook" → `page: 'apply-carrier'`). Logged-in users go straight to their portal. API routes under `/api/v1/*` are fine.
4. **Dev server:** port 3000 only. Restart with: `pkill -f "next dev"; cd /home/z/my-project && (nohup bun run dev > /dev/null 2>&1 &)`. Logs: `/home/z/my-project/dev.log`.
5. **Workflow engine** starts via `src/instrumentation.ts` → `startEngine()` — a fresh server start is required after creating/editing it. Handlers: `notification.send`, `insurance.expiryScan` (daily, self-rescheduling), `webhook.deliver` (outbound webhooks, 8 attempts, backoff, DLQ).
6. **GPS simulator mini-service:** `mini-services/gps-simulator/` on port **3031** (`bun run dev`, logs `/home/z/my-project/gps-simulator.log`). Routes: `POST /simulate` {shipmentNumber, originCity/State, destCity/State, intervalSec?, maxSteps?}, `POST /stop`, `GET /status`, `POST /selftest` (exercises all ingest guards), `POST /webhook-receiver` (demo customer endpoint verifying signatures) + `GET /webhook-receiver`. Frontend reaches it via `api(path, { port: 3031 })` → gateway `?XTransformPort=3031`.
7. **Do not run `bun run build`** (sandbox limitation). Use lint + dev server + browser verification.
8. **Local file storage** (`src/lib/storage.ts`): documents stored under `upload/` (gitignored), addressed by logical fileKey (`carrier-docs/<uuid>-<name>.pdf`), served auth-guarded via `GET /api/v1/files/<key...>`. Seed writes tiny real PDFs so document downloads demo correctly.
9. **Geocoding for demo lanes:** `src/lib/geo/cities.ts` is a static city→coords table (shared concept with the simulator's copy). Ingest geocodes destinations as a fallback and persists resolved coords on the shipment.

## 3. Build state

### DONE — Slice 4 (AI document extraction + POD filing) ✅ verified end-to-end this session
- **AI adapter** (`src/lib/ai/extract.ts`): vision chat completion — PDFs sent as `file_url` data URLs, images as `image_url` base64. Strict-JSON prompt per doc type (BOL/INVOICE/POD/RATE_CONFIRMATION/OTHER) with self-reported confidence. **Provider resolution (updated):** `AI_API_KEY` (alone → Gemini free tier: base `https://generativelanguage.googleapis.com/v1beta/openai`, model `gemini-3.8-flash`; `AI_BASE_URL`/`AI_MODEL` override for any OpenAI-compatible vendor) → `ZAI_API_KEY` alone → direct open-platform client (`https://api.z.ai/api/paas/v4`, model `glm-4.5v`, optional `ZAI_BASE_URL`/`ZAI_MODEL` overrides); `ZAI_API_KEY`+`ZAI_TOKEN`+`ZAI_BASE_URL` → SDK explicit config; no env → SDK config-file chain. **Live-verified paths:** sandbox SDK path extracted a test image cleanly (bolNumber read correctly); owner's open-platform key authenticates but its free tier is text-only (`glm-4.5v` → `1113 Insufficient balance`); owner's Gemini key authenticated successfully (sandbox-only Google location block, works from Vercel).
- **Fallback** (`src/lib/ai/pdf-text.ts`): when the AI provider is unreachable/unauthorized AND the doc is a PDF → deterministic text-run extraction (BT/Tj + Flate inflate) mapped by freight-label regexes with next-label terminators, engine `text-fallback`, confidence 0.5 → **always NEEDS_REVIEW**, never auto-accepted. Images without working AI → FAILED (no OCR fallback).
- **Engine** `extraction.run` (in `bootstrap.ts`, maxAttempts 2): marks RUNNING/PROCESSING → AI (or fallback) → transaction: COMPLETED+PROCESSED (auto-accept ≥ 0.75 confidence, zai only) or NEEDS_REVIEW (+WARNING admin notification) or FAILED (+job retry then dead-letter). Result notification idempotent per extraction.
- **Routes:** `GET/POST /shipments/:id/documents` (role-scoped list w/ extraction status; upload ADMIN + assigned CARRIER; Zod-validated types BOL/INVOICE/RATE_CONFIRMATION/POD/OTHER). **POD filing:** uploading type=POD on AT_DELIVERY/DELIVERED walks the lifecycle AT_DELIVERY→DELIVERED→POD_RECEIVED in one transaction (two STATUS_CHANGED events, deliveredAt+podReceivedAt set, admin + per-customer-user notifications via `db.user.findMany({customerId, role CUSTOMER})` — NEVER pass `customerId` (Customer row id) as `Notification.userId`; that FK bites). `GET /admin/extractions?status=` (AI Document Desk queue + counts) and `POST /admin/extractions/:id/review` (approve / correct w/ field merge → confidence 1 / reject w/ reason → ARCHIVED; all audited). `GET /files/<key...>` now serves `shipment-docs/` with RBAC (ADMIN any; CARRIER/CUSTOMER only own-shipment docs).
- **UI:** shipment detail new "Documents & AI extraction" card (`src/components/lanebook/shipment-docs.tsx`): upload dialog w/ type select + POD warning, per-doc type/status badges, View download link, AI block (status label, confidence chip, summary, field grid, review timestamp), admin Review dialog (editable field rows → approve/correct, two-step reject w/ reason), "File POD" quick action when AT_DELIVERY/DELIVERED. Admin nav → **AI Document Desk** (`AdminExtractions` in admin-portal.tsx, page `extractions`): stat cards (needs review / auto-processed / failed / pipeline), status filters, queue rows w/ inline Approve/Correct/Reject dialogs, shipment links, 10s poll.
- **Fixed during verification:** `api()` client now defaults `method: 'POST'` when `json` is provided (a `json`-without-method call previously built a GET-with-body → fetch throws client-side before any request — the browser approve "Review failed" ghost bug). Customer.name → `companyName` in the desk query.
- **Verified:** upload → extraction job → fallback parse (11 clean BOL fields) → NEEDS_REVIEW → browser approve/correct (COMPLETED/PROCESSED, confidence 1, reviewedAt) → POD upload on AT_DELIVERY → POD_RECEIVED with both events + customer/admin notifications; desk queue live-updates; zero console errors; lint clean.

### DONE — Public landing page (KV-spec scroll experience, rebranded) ✅ browser-verified this session
- `src/components/lanebook/landing.tsx` — single client component implementing the detailed "KV freight landing" spec rebranded for LaneBook with the amber palette (accent `#f59e0b`, deep `#b45309`; NO blue). Three scroll-driven sections, one rAF loop, faithful to the spec:
  1. **Globe hero** — canvas-drawn 3D dotted globe (3,762 land dots precomputed by `scripts/gen-landdots.mjs` from world-atlas land-50m TopoJSON → `public/landdots.json`), 2.4°/s rotation, depth-bucketed dots, Rotterdam/Lagos/Santos pins + great-circle arcs with intro sequencing, Anton headline "EVERY LEG / OF THE / ROUTE" with steps(14) glitch reveal, mono vertical nav, GET A QUOTE (→ portal login) + OUR SERVICES pills, PORTAL LOGIN button top-right.
  2. **Horizon glow transition** — fixed amber "planet edge" radial glow rises 1:1 with scroll, decelerates near top, fades as stats arrive; headline glitch-out (stepped jitter, clip wipe, cobalt→amber ghost shadows), hero holds fixed in sticky mode (wrapper 165vh).
  3. **Stats (#about)** — pinned photo + "WE MOVE FREIGHT. WE OWN THE OUTCOME." (sticky pin releases exactly when col bottom hits viewport bottom), intro + 5 counting stats (2 500+, 98.2%, 8+, 60+, 24/7) with glitch reveals, count-ups (ease-out-cubic 1.6s), hairline draw via CSS.registerProperty(`--lb-hl`).
  4. **Services (#services)** — scrubbed CloudFront video (1080p/720p switch ≤900px, poster), giant "OUR SERVICES" letters behind truck via mix-blend darken, KM/H scroll-speed readout, black band with lead headline (amber third line) + 5 LaneBook service cards (quote/booking, tendering, GPS, docs/POD, AI extraction) with white→amber→transparent text sweep, outline pill.
- Responsive modes verified in browser at 1440×900 (sticky), 375×812 (portrait: stacked stats, phone services framing), 568×320 (short landscape). Reduced-motion honored; `?rec=1` recorder mode (window.__recTime). Zero page errors; lint clean.
- **Brand/perf refresh (commit `7040c51`, pushed):** animated SVG semi-rig logo (`src/components/lanebook/brand-logo.tsx` — rotating rims, running road dashes, speed streaks, sheen sweep, reduced-motion static mode), premium multi-column footer with giant LANEBOOK watermark, scroll-perf pass (transform-only horizon glow layer, cached offsets, quantized style writes, view-gated video scrub).
- **Integration:** default SPA view is now `page: 'landing'` (store `PortalPage` + `'login'` added); `SessionGate` renders `LandingPage` when logged out and page==='landing'; login view has "← Back to site" both panels; scroll resets on public-view switch. Fonts via next/font (Anton/Archivo/JetBrains Mono → `--font-anton/--font-archivo/--font-jbmono` on `<body>`).
- **Gotchas fixed during verification (do not regress):** module-level `const CSS` shadows `window.CSS` (renamed `LB_CSS`); `#lb-root *{margin:0;padding:0}` reset had ID specificity and killed ALL class margins (removed — Tailwind preflight suffices); `#lb-root button` reset beat `.lb-pill` styles (pill/vnav/portal rules prefixed with `#lb-root`); Tailwind preflight `video{max-width:100%}` broke cover-sized video (added `max-width:none`); stats photo `<i>` escaped clipping in portrait mode (`.lb-port .lb-ph` is `position:relative`); hp-framing `--edge-px` must be `0.36*vh` (band edge), not the video top.

### DONE — Slice 3 (GPS webhooks + outbound subscriptions) ✅ verified end-to-end
- **Inbound ingest:** `POST /api/v1/webhooks/tracking` (public, HMAC-SHA256 over `"<timestamp>.<rawBody>"` in `X-Lanebook-Signature`, ±5 min replay window). Core lib: `src/lib/webhooks/{signing,ingest,outbound}.ts`. Guards verified by curl AND the simulator `/selftest`: tampered sig → 401, missing sig → 401, stale timestamp → 401, duplicate eventId → `duplicate`, stale seq → `stale_seq`, unknown shipment → `unknown_shipment`. Batch support (≤100 events), always-200 per-event report on success paths.
- **Lifecycle automation from GPS:** first ping on DISPATCHED → auto-advance IN_TRANSIT ("carrier checked in at pickup") + notifications; geofence arrival (≤5 km of destination, haversine) → GEO_FENCE_ARRIVAL + auto-advance AT_DELIVERY + notifications. All atomic with the ping write; outbound fan-out for `tracking.ping` + `shipment.status.changed`.
- **Outbound webhooks:** `WebhookEndpoint` (label/url/secret/events/active) + `WebhookDelivery` models. `POST /admin/webhooks/endpoints` (+ PATCH rotate/pause, DELETE, GET list w/ counters), deliveries log per endpoint, `POST .../deliveries/:id/replay` (DLQ drain). Engine `webhook.deliver` handler signs and POSTs (8 attempts, backoff+jitter, dead-letters the delivery on exhaustion, endpoint-disabled short-circuit). Secret shown exactly once on create/rotate.
- **Device simulator (mini-service :3031):** signed pings every N sec along origin→destination interpolation; doubles as the demo customer webhook receiver (verifies HMAC, stores last 50). Admin UI: shipment detail has "Simulate ping" (one-shot via `POST /admin/shipments/:id/simulate-ping`, advances route ~12% w/ jitter) + "Start live simulation" (through the gateway). `POST /selftest` runs all 5 guard checks in one call.
- **UI:** admin nav → Webhooks page (`AdminWebhooks`): stats, endpoint cards (events chips, counters, pause/resume/rotate/delete), inline delivery log with status chips + replay; shipment detail simulator controls (admin-only). Seed: demo endpoint `Meridian Foods — live tracking feed` → `http://localhost:3031/webhook-receiver` with matching secret (deliveries verify end-to-end).
- **Verified:** signed ingest, all 5 security guards, pickup auto-detection (DISPATCHED→IN_TRANSIT), geofence arrival (IN_TRANSIT→AT_DELIVERY w/ GEO_FENCE_ARRIVAL), outbound fan-out delivered + signature-verified at receiver, admin UI create/secret-reveal/pause/delete, delivery log with DELIVERED + replay, live 40-step simulation Sacramento→Boise, mobile render, zero console errors. Lint clean.

### DONE — Slice 2 (carrier onboarding + rate confirmations) ✅ verified end-to-end this session
- Verification: golden path via curl (apply → docs → approve w/ temp password → temp login → tender LB-2025-00002 → Ridgeline accept → DISPATCHED w/ CARRIER_ASSIGNED + STATUS_CHANGED events → notifications delivered) + full browser pass (login, admin carriers page w/ pipeline stats + tender book, carrier portal My Loads/Rate Inbox ($5,000 accepted revenue)/Documents (insurance expiry warning), public apply form w/ 2 PDF uploads → toast → appears in admin queue PENDING). One-open-RC guard re-verified (409 on duplicate tender).
- Fixed: `SessionGate` missing `page` selector (blocked apply-view routing — the Slice 2 blocker from the .env wipe).
- Backend: public `POST /carriers/apply` (MC/DOT dup-guard) + `POST /carriers/apply/:id/documents` (multipart); `GET /carriers/:id`; admin `GET /admin/carriers`, `/approve` (requires MC_AUTHORITY + INSURANCE_CERT, provisions CARRIER user, temp password returned once), `/reject`, `/suspend`, `/documents` (ops upload), `/documents/:docId/review`; `GET /files/<key...>` (RBAC downloads). Rate confirmations: `GET /rate-confirmations`, `POST /shipments/:id/rate-confirmations` (tender, one open/accepted per shipment, optional send), `/send|accept|decline`. Accept transaction: SENT→ACCEPTED lock, carrier assign, BOOKED→DISPATCHED auto-advance, sets carrierRate, notifies admins + customer.
- Engine: daily `insurance.expiryScan` (WARNING ≤14d, ERROR lapsed; self-reschedules). Seed: PENDING "Sunrise Logistics Inc." w/ 2 PDFs, Ridgeline COI + insurance expiring +10d, ACCEPTED RC-2025-00001, tender demo LB-2025-00002.
- Frontend: public `CarrierApplyView` (split-screen + 3 uploads), admin `AdminCarriers` (stats, compliance chips, review dialog, temp-credentials card, reject/suspend), tender dialog w/ live margin, carrier `CarrierRateInbox` + `CarrierDocuments`, nav updated.
- Also fixed this session: engine `enqueue` P2002 on duplicate idempotency keys (daily scan boot re-enqueue) → now returns the existing job.

### DONE — Slice 1 (quote-to-booking core) ✅ browser-verified end-to-end
- Prisma schema (full domain: users, customers, carriers, documents, quotes, shipments, events, pings, docs/extraction, rate confirmations, webhooks, Job/Outbox engine tables, notifications, audit, idempotency) — **pushed to Neon**
- Seed: 3 demo accounts, 3 quotes, 3 shipments (one IN_TRANSIT with GPS ping history), notifications. `bun run db:seed` (idempotent)
- Auth: JWT httpOnly cookie sessions (`src/lib/auth/`), bcrypt, RBAC helpers (`requireRole`), audit log writes
- REST API v1 (all role-scoped, Zod-validated, envelope responses): auth (login/logout/me), quotes (list/create/detail/price/accept/decline), shipments (list/detail/advance), notifications (list/mark-read), admin overview KPIs
- Quote→booking is atomic: quote locks (updateMany status guard), shipment + CREATED event in one transaction
- Shipment state machine: `src/lib/domain/lifecycle.ts` — server-side transition validation, optimistic locking on advance
- **In-house workflow engine** (`src/lib/workflow/`): transactional outbox, `FOR UPDATE SKIP LOCKED` job claiming, exponential backoff + jitter, dead-lettering, 15s worker tick via instrumentation
- Frontend SPA (premium stone/amber freight aesthetic): login with demo-account chips, sidebar shell, notification bell (20s poll), customer portal (dashboard stats, new-quote form, quotes list, shipments list, shipment detail w/ 7-step stepper + audit timeline + SVG GPS route map), admin console (KPI overview + live event stream, quote queue w/ margin pricing, shipments board w/ advance dialog), carrier portal (assigned loads)

### DONE — Slice 4 COMPLETE (Settlements: payout records + views) ✅ verified end-to-end this session
- **Model:** `Settlement` (unique per shipment, `SET-YYYY-NNNNN` numbers, amount = shipment `carrierRate`, PENDING → PAID with method/reference/notes/paidAt/paidByAdmin). Schema pushed to Neon; relations on Shipment, Carrier, User (`"SettlementPaidBy"`).
- **Accrual — three redundant paths, all idempotent** (`src/lib/domain/settlements.ts` `accrueSettlement(tx, shipment)`, unique `shipmentId` + null-guard on carrier/carrierRate): (1) inline in POD filing transaction (`shipments/:id/documents` POST — accrues in the same tx that walks AT_DELIVERY→DELIVERED→POD_RECEIVED, returns `settlementAccrued` number, upload toast mentions the payout); (2) inline in `shipments/:id/advance` when target is DELIVERED/POD_RECEIVED; (3) engine daily `settlement.accrualScan` (self-rescheduling 03:00 UTC, boot-seeded, skips shipments without carrier/carrierRate — e.g. simulator geofence-advanced demo loads). Carrier users get "Payout accrued" notifications on every path.
- **Routes:** `GET /settlements` (CARRIER own rows / ADMIN all, includes shipment lane + carrier identity + money `totals` for stat cards; CUSTOMER 403) and `POST /admin/settlements/:id/mark-paid` (PENDING→PAID optimistic lock, 409 on double-pay, audited, carrier notified). `nextNumber` now takes an optional transaction executor (needed for in-tx SET numbers) and supports `SET` prefix.
- **UI:** carrier portal **Settlements** page (pending/paid/earned stat cards, payout records with lane + WIRE/ACH badge + reference) and admin **Settlements** page (money stats, All/Pending/Paid filter pills, Mark-paid dialog: method select + reference + notes → emerald confirm); both wired into nav (`Banknote` icon) + store page `settlements`. POD upload toast mentions the accrued payout number.
- **Seed:** `ensureSettlements()` (runs every seed) upserts the LB-2025-00003 payout as PAID/WIRE/WIR-88214 — by shipmentId lookup (not hardcoded number) so it can't collide with scan-generated settlements.
- **Verified via curl AND browser:** POD filing → in-tx accrual (PENDING $1,250, totals correct) → admin mark-paid dialog (WIRE/ref) → PAID with reference shown in both portals → double-pay 409 → carrier sees only own settlement → customer 403 → notifications (accrued + paid) delivered → daily scan COMPLETED and correctly skips carrier-less loads. Zero console errors, lint clean.

### NEXT — Infra only (all 4 slices are now feature-complete)
1. **AI provider — SOLVED, 100% free (owner action: add env in Vercel):** Google AI Studio Gemini key (project "LaneBook") authenticates successfully (verified: key recognized, models reachable; `gemini-2.5-flash` is retired for new accounts → current models are `gemini-3.8-flash` / `gemini-3.5-flash-lite`, both vision-capable, free tier, no card). **One env var activates it:** `AI_API_KEY` alone now defaults to Gemini's OpenAI-compat endpoint + `gemini-3.8-flash` (`AI_BASE_URL`/`AI_MODEL` still override for any other vendor). Takes precedence over `ZAI_API_KEY`, which stays configured as an inert fallback. NOTE: sandbox egress is Google-location-blocked (FAILED_PRECONDITION "User location is not supported") — live extraction can only be verified on Vercel/production; sandbox keeps using the SDK config-file chain.
2. **Infra:** Dockerfile, docker-compose, GitHub Actions CI (lint + typecheck + build), AWS deployment runbook, `.env.example`.
3. Optional polish backlog (not slice-blocking): customer-facing invoice view, settlement export (CSV), multi-shipment payout batching.

## 4. Demo accounts (seeded)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@lanebook.io` | `Lanebook!2025` |
| Customer | `demo@meridianfoods.com` | `Customer!2025` |
| Carrier | `dispatch@ridgelinetransport.com` | `Carrier!2025` |

Note: Sunrise Logistics Inc. was approved during verification → carrier login `dispatch@sunriselogistics.com` (temp password shown once in admin UI at approval time; new approvals generate new temp passwords).

## 5. Key files map

```
src/lib/env.ts                      — runtime env bootstrap (shadowed-DATABASE_URL fix)
src/lib/db.ts                       — Prisma client singleton
src/lib/auth/{jwt,session}.ts       — JWT signing, cookie session, RBAC guards
src/lib/api/response.ts             — ApiError + ok/fail envelope
src/lib/domain/{lifecycle,schemas,numbers}.ts — state machine, Zod schemas, ref numbers
src/lib/workflow/{engine,bootstrap}.ts — job queue + outbox, handlers (notifications, insurance scan, webhook.deliver), worker tick
src/lib/webhooks/{signing,ingest,outbound}.ts — HMAC signing, GPS ingest pipeline, outbound fan-out
src/lib/geo/cities.ts               — demo geocode table
src/lib/audit.ts                    — audit log writer
src/lib/ai/{extract,pdf-text}.ts    — Z.AI vision extraction adapter + deterministic PDF fallback
src/lib/api-client.ts               — frontend fetch wrapper (envelope unwrap; `port` option targets mini-services via gateway)
src/lib/store/app-store.ts          — Zustand SPA router/session
src/instrumentation.ts              — starts workflow engine on server boot
src/components/lanebook/*           — landing (public scroll experience), login, shell, shared, customer/admin/carrier portals, admin-carriers, admin-webhooks, carrier-apply
public/landdots.json                — precomputed globe dots (regenerate via `bun scripts/gen-landdots.mjs`)
src/app/api/v1/**                   — REST endpoints (incl. /webhooks/tracking, /admin/webhooks/*, /admin/shipments/:id/simulate-ping)
mini-services/gps-simulator/        — device fleet simulator + demo webhook receiver (:3031)
prisma/{schema.prisma,seed.ts}      — domain model + demo seed
README.md                           — public-facing (keep premium; owner asks for aesthetic simplicity)
```

## 6. Conventions & owner preferences

- Code style: strict TS, ES6 imports, shadcn/ui primitives, `sonner` toasts, stone/amber palette (avoid blue/indigo), mobile-first responsive, sticky footer rule N/A (app shell), 44px touch targets.
- Every milestone: `bun run lint` → restart dev server → curl-test new endpoints → update this file → **commit & push to GitHub** → update repo About via GitHub API if warranted.
- Owner protocol: push regularly; **before running low on capacity, notify owner and hand over this file + a continuation prompt** so another agent can resume.
- Honesty rule for owner's CV: never claim the platform is finished or has clients; it is an in-progress professional build.

