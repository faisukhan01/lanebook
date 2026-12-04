# Lanebook — Agent Handoff & Project Context

> **Purpose:** this file lets any agent (or human) resume work instantly.
> Update it at the end of every working session, before pushing.

---

## 1. Project snapshot (always read this first)

- **What:** Lanebook TMS — freight operations platform (customer portal, carrier portal, ops console) covering quote → booking → rate confirmation → GPS tracking → POD, with an in-house workflow engine replacing n8n and HMAC-signed webhook pipelines.
- **Why:** Faisal Arslan Khan (owner) listed this on his CV and is job-hunting; it doubles as a sellable product for logistics companies. Priority order: (1) make it demoable for interviews/clients, (2) professional code quality, (3) full CV-bullet coverage.
- **Repo:** `github.com/faisukhan01/lanebook` (main branch). Sandbox working copy: `/home/z/my-project`.
- **Stack:** Next.js 16 App Router + TypeScript (single app: SPA portals + REST API `/api/v1/*`), Prisma 6 → **Neon PostgreSQL** (pooled runtime URL + direct migration URL), Tailwind 4 + shadcn/ui, TanStack Query + Zustand, jose (JWT) + bcryptjs.
- **AI:** use z-ai-web-dev-sdk for LLM calls (document extraction, Slice 4) — backend only. Owner has no OpenAI/Claude key for now; the LLM adapter should stay provider-swappable.

## 2. Critical environment facts (do not rediscover the hard way)

1. **The sandbox shell exports a global `DATABASE_URL` (sqlite) that shadows `.env`.** Prisma CLI overrides it, runtime processes don't. `src/lib/env.ts` (`ensureDatabaseEnv()`) fixes this — it is imported by `src/lib/db.ts` and `prisma/seed.ts`. Do not remove it. Standalone `bun` scripts must `import '../src/lib/env'` before importing Prisma.
2. **Credentials are RESTORED (this session).** `.env` now contains: `DATABASE_URL` (pooled host), `DIRECT_URL` (direct host), `JWT_SECRET`, `WEBHOOK_SIGNING_SECRET` (device-gateway HMAC), `DEMO_RECEIVER_SECRET` (demo webhook receiver). Owner's GitHub token is embedded in the git remote. Do not commit `.env`.
3. **UI constraint:** the user's preview only serves `/` — all portals are a client-side SPA in `src/app/page.tsx` (Zustand view routing). API routes under `/api/v1/*` are fine. The public carrier application lives INSIDE the SPA (login screen → "Haul with Lanebook" → `page: 'apply-carrier'`).
4. **Dev server:** port 3000 only. Restart with: `pkill -f "next dev"; cd /home/z/my-project && (nohup bun run dev > /dev/null 2>&1 &)`. Logs: `/home/z/my-project/dev.log`.
5. **Workflow engine** starts via `src/instrumentation.ts` → `startEngine()` — a fresh server start is required after creating/editing it. Handlers: `notification.send`, `insurance.expiryScan` (daily, self-rescheduling), `webhook.deliver` (outbound webhooks, 8 attempts, backoff, DLQ).
6. **GPS simulator mini-service:** `mini-services/gps-simulator/` on port **3031** (`bun run dev`, logs `/home/z/my-project/gps-simulator.log`). Routes: `POST /simulate` {shipmentNumber, originCity/State, destCity/State, intervalSec?, maxSteps?}, `POST /stop`, `GET /status`, `POST /selftest` (exercises all ingest guards), `POST /webhook-receiver` (demo customer endpoint verifying signatures) + `GET /webhook-receiver`. Frontend reaches it via `api(path, { port: 3031 })` → gateway `?XTransformPort=3031`.
7. **Do not run `bun run build`** (sandbox limitation). Use lint + dev server + browser verification.
8. **Local file storage** (`src/lib/storage.ts`): documents stored under `upload/` (gitignored), addressed by logical fileKey (`carrier-docs/<uuid>-<name>.pdf`), served auth-guarded via `GET /api/v1/files/<key...>`. Seed writes tiny real PDFs so document downloads demo correctly.
9. **Geocoding for demo lanes:** `src/lib/geo/cities.ts` is a static city→coords table (shared concept with the simulator's copy). Ingest geocodes destinations as a fallback and persists resolved coords on the shipment.

## 3. Build state

### DONE — Slice 3 (GPS webhooks + outbound subscriptions) ✅ verified end-to-end this session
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

### NEXT — Slice 4 (AI document extraction + settlements)
1. Shipment document upload (BOL/INVOICE/POD) → `extraction.run` engine job → z-ai-web-dev-sdk LLM extraction (provider-swappable adapter, backend only)
2. Confidence score → auto-accept above threshold or NEEDS_REVIEW exception queue UI → review endpoint (approve/correct)
3. POD handling: POD_RECEIVED terminal state w/ document attach
4. Payout records + settlements view (carrier portal + admin)
- Then Infra: Dockerfile, docker-compose, GitHub Actions CI (lint + typecheck + build), AWS deployment runbook, `.env.example`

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
src/lib/api-client.ts               — frontend fetch wrapper (envelope unwrap; `port` option targets mini-services via gateway)
src/lib/store/app-store.ts          — Zustand SPA router/session
src/instrumentation.ts              — starts workflow engine on server boot
src/components/lanebook/*           — login, shell, shared, customer/admin/carrier portals, admin-carriers, admin-webhooks, carrier-apply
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

