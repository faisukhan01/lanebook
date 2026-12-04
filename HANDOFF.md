# Lanebook — Agent Handoff & Project Context

> **Purpose:** this file lets any agent (or human) resume work instantly.
> Update it at the end of every working session, before pushing.

---

## 1. Project snapshot (always read this first)

- **What:** Lanebook TMS — freight operations platform (customer portal, carrier portal, ops console) covering quote → booking → rate confirmation → tracking → POD, with an in-house workflow engine replacing n8n.
- **Why:** Faisal Arslan Khan (owner) listed this on his CV and is job-hunting; it doubles as a sellable product for logistics companies. Priority order: (1) make it demoable for interviews/clients, (2) professional code quality, (3) full CV-bullet coverage.
- **Repo:** `github.com/faisukhan01/lanebook` (main branch). Sandbox working copy: `/home/z/my-project`.
- **Stack:** Next.js 16 App Router + TypeScript (single app: SPA portals + REST API `/api/v1/*`), Prisma 6 → **Neon PostgreSQL** (pooled runtime URL + direct migration URL), Tailwind 4 + shadcn/ui, TanStack Query + Zustand, jose (JWT) + bcryptjs.
- **AI:** use z-ai-web-dev-sdk for LLM calls (document extraction, Slice 4) — backend only. Owner has no OpenAI/Claude key for now; the LLM adapter should stay provider-swappable.

## 2. Critical environment facts (do not rediscover the hard way)

1. **The sandbox shell exports a global `DATABASE_URL` (sqlite) that shadows `.env`.** Prisma CLI overrides it, runtime processes don't. `src/lib/env.ts` (`ensureDatabaseEnv()`) fixes this — it is imported by `src/lib/db.ts` and `prisma/seed.ts`. Do not remove it.
2. **⚠ INCIDENT (current session): the sandbox was reset and `.env` was regenerated with sandbox defaults — the Neon `DATABASE_URL`, `DIRECT_URL` and `JWT_SECRET` were LOST.** The connection strings exist nowhere in the sandbox (no backups, no history). Only the owner can restore them (Neon console → connection strings: pooled runtime URL + direct URL). `.env` must contain: `DATABASE_URL=` (pooled `-pooler` host), `DIRECT_URL=` (direct host), `JWT_SECRET=`. Until restored, DB-dependent verification cannot run. Neon DB itself is untouched server-side (schema + Slice 1 data intact).
3. **UI constraint:** the user's preview only serves `/` — all portals are a client-side SPA in `src/app/page.tsx` (Zustand view routing). API routes under `/api/v1/*` are fine. The public carrier application lives INSIDE the SPA (login screen → "Haul with Lanebook" → `page: 'apply-carrier'`).
4. **Dev server:** port 3000 only. Restart with: `pkill -f "next dev"; cd /home/z/my-project && (nohup bun run dev > /dev/null 2>&1 &)`. Logs: `/home/z/my-project/dev.log`.
5. **Workflow engine** starts via `src/instrumentation.ts` → `startEngine()` — a fresh server start is required after creating/editing it (a running server won't pick it up). The daily `insurance.expiryScan` job self-reschedules via idempotency keys (`insurance-scan:<date>`).
6. **Git push** uses remote `origin` with token embedded (`x-access-token:<TOKEN>`). Never commit `.env` or tokens. `.gitignore` excludes sandbox infra (`examples/`, `mini-services/`, `.zscripts/`, `skills/`, `download/`, `upload/`, `tests/`, `db/`, `Caddyfile`).
7. **Do not run `bun run build`** (sandbox limitation). Use lint + dev server + browser verification.
8. **Local file storage** (`src/lib/storage.ts`): documents stored under `upload/` (gitignored), addressed by logical fileKey (`carrier-docs/<uuid>-<name>.pdf`), served auth-guarded via `GET /api/v1/files/<key...>` (admin: all; carrier: own docs only; customer: carrier docs blocked). Seed writes tiny real PDFs so document downloads demo correctly.

## 3. Build state

### DONE — Slice 2 code complete (carrier onboarding + rate confirmations) ⚠ written + lint-clean, browser verification PENDING Neon reconnect
- **Blocked by:** `.env` wipe (see §2 fact 2). Once the owner restores DATABASE_URL/DIRECT_URL/JWT_SECRET: run `bun run db:seed` (idempotent, adds Slice 2 demo data), restart dev server, then browser-verify the golden paths listed below.
- **Backend routes:** public `POST /carriers/apply` (MC/DOT registration, dup-guard on MC, admin notification via engine) + `POST /carriers/apply/:id/documents` (multipart, only while PENDING); `GET /carriers/:id` (admin/own); admin `GET /admin/carriers` (status filter + summary), `POST /admin/carriers/:id/approve` (requires MC_AUTHORITY + INSURANCE_CERT docs, future insuranceExpiry; provisions CARRIER user with generated temp password returned ONCE), `/reject`, `/suspend` (deactivates logins), `POST /admin/carriers/:id/documents` (ops upload on behalf), `POST /admin/carriers/:id/documents/:docId/review` (verify/flag + expiry); `GET /files/<key...>` (auth-guarded downloads); rate confirmations: `GET /rate-confirmations` (role-scoped), `POST /shipments/:id/rate-confirmations` (tender, one open/accepted per shipment, optional `send: true`), `POST /rate-confirmations/:id/send|accept|decline`.
- **Rate-con accept transaction** (the Slice 2 heart): SENT→ACCEPTED, sets shipment.carrierRate, assigns carrier (CARRIER_ASSIGNED event), auto-advances BOOKED→DISPATCHED (STATUS_CHANGED event) — all atomic; notifies admins + customer users. Decline writes an EXCEPTION_RAISED timeline event + alerts ops.
- **Engine:** daily `insurance.expiryScan` handler (WARNING ≤14d, ERROR lapsed; self-reschedules, idempotent per day/carrier/expiry).
- **Frontend:** public `CarrierApplyView` (split-screen form + 3 doc uploads) reachable from login; admin `AdminCarriers` page (pipeline stats, compliance chips, review dialog: docs download/verify/flag/upload-on-behalf, approve with insurance expiry → temp-credentials copy card, reject w/ reason, suspend) + tender book; `AdminShipments` Tender dialog (approved-carrier select + carrier rate + live margin) with SENT/DRAFT chips; carrier portal `CarrierRateInbox` (accept/decline w/ reason, revenue stat) + `CarrierDocuments` (status, download, re-upload); nav updated (Rate Inbox/Documents real pages).
- **Seed (`ensureSlice2`, idempotent):** PENDING "Sunrise Logistics Inc." with 2 real PDF docs; Ridgeline insurance expiry +10d (triggers the daily scan demo) + real COI PDF; ACCEPTED RC-2025-00001 on LB-2025-00001; LB-2025-00002 BOOKED with no carrier (live tender demo).
- **`bun run lint`: clean.** No schema changes needed (Slice 1 schema already had Carrier/RateConfirmation/etc.).
- **Verification still to do after Neon restore:** curl golden path (apply → docs → approve → login temp password → tender LB-2025-00002 → carrier accept → LB-2025-00002 DISPATCHED), browser-verify all new UI incl. mobile, then mark Slice 2 DONE and proceed to Slice 3.

### DONE — Slice 1 (quote-to-booking core) ✅ browser-verified end-to-end
- **Verification (agent-browser, Dec 2026 session):** login (customer+admin), customer dashboard stats from Neon, shipment detail (7-step stepper, SVG GPS route map, audit timeline), admin KPI overview, quote pricing with live margin preview (25.5% · $600), quote issued, lifecycle advance BOOKED→DISPATCHED via UI, mobile viewport responsive, zero console/runtime errors, curl-tested golden path (submit → price → accept → engine notifications delivered).
- Prisma schema (full domain: users, customers, carriers, documents, quotes, shipments, events, pings, docs/extraction, rate confirmations, Job/Outbox engine tables, notifications, audit, idempotency) — **pushed to Neon**
- Seed: 3 demo accounts, 3 quotes, 3 shipments (one IN_TRANSIT with GPS ping history), notifications. `bun run db:seed` (idempotent)
- Auth: JWT httpOnly cookie sessions (`src/lib/auth/`), bcrypt, RBAC helpers (`requireRole`), audit log writes
- REST API v1 (all role-scoped, Zod-validated, envelope responses): auth (login/logout/me), quotes (list/create/detail/price/accept/decline), shipments (list/detail/advance), notifications (list/mark-read), admin overview KPIs
- Quote→booking is atomic: quote locks (updateMany status guard), shipment + CREATED event in one transaction
- Shipment state machine: `src/lib/domain/lifecycle.ts` — server-side transition validation, optimistic locking on advance
- **In-house workflow engine** (`src/lib/workflow/`): transactional outbox, `FOR UPDATE SKIP LOCKED` job claiming, exponential backoff + jitter, dead-lettering, `notification.send` handler with admin broadcast, 15s worker tick via instrumentation. Verified: jobs COMPLETED, outbox drained, notifications created.
- Frontend SPA (premium stone/amber freight aesthetic): login with demo-account chips, sidebar shell, notification bell (20s poll), customer portal (dashboard stats, new-quote form, quotes list with accept/decline dialogs, shipments list, shipment detail with 7-step stepper + audit timeline + SVG GPS route map), admin console (KPI overview + live event stream, quote queue with margin pricing dialog, shipments board with advance dialog, carriers placeholder), carrier portal (assigned loads)
- Golden path tested via curl: customer submit → admin price → customer accept → shipment created → engine notifications delivered

### NEXT — Slice 2 (carrier onboarding + rate confirmations)
1. `POST /api/v1/carriers/apply` (public registration w/ MC/DOT), document upload endpoints (store files under `upload/` in sandbox; object-storage-agnostic fileKey), admin approve/reject + insurance expiry tracking
2. Carrier user creation on approval; carrier portal upgrade: load accept/decline, document status view
3. Rate confirmation model flow: draft → send → carrier accept/decline (buttons in carrier portal + ops console)
4. UI: admin carriers management page (replace placeholder in `admin-portal.tsx` → `AdminCarriers`)

### THEN — Slice 3 (GPS webhooks) / Slice 4 (AI extraction) / Infra
- Slice 3: `POST /api/v1/webhooks/tracking` (HMAC signature verify, idempotency by device eventId, per-shipment sequence check), GPS device simulator script (mini-service or cron ping generator), outbound webhook subscriptions (signed delivery + retry + DLQ via engine)
- Slice 4: document upload → `extraction.run` engine job → z-ai-web-dev-sdk LLM extraction → confidence score → auto-accept or NEEDS_REVIEW exception queue UI → review endpoint; payout records + settlements view
- Infra: Dockerfile, docker-compose, GitHub Actions CI (lint + typecheck + build), AWS deployment runbook, `.env.example`

## 4. Demo accounts (seeded)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@lanebook.io` | `Lanebook!2025` |
| Customer | `demo@meridianfoods.com` | `Customer!2025` |
| Carrier | `dispatch@ridgelinetransport.com` | `Carrier!2025` |

## 5. Key files map

```
src/lib/env.ts                      — runtime env bootstrap (shadowed-DATABASE_URL fix)
src/lib/db.ts                       — Prisma client singleton
src/lib/auth/{jwt,session}.ts       — JWT signing, cookie session, RBAC guards
src/lib/api/response.ts             — ApiError + ok/fail envelope
src/lib/domain/{lifecycle,schemas,numbers}.ts — state machine, Zod schemas, ref numbers
src/lib/workflow/{engine,bootstrap}.ts — job queue + outbox, handlers, worker tick
src/lib/audit.ts                    — audit log writer
src/lib/api-client.ts               — frontend fetch wrapper (envelope unwrap)
src/lib/store/app-store.ts          — Zustand SPA router/session
src/instrumentation.ts              — starts workflow engine on server boot
src/components/lanebook/*           — login, shell, shared, customer/admin/carrier portals
src/app/api/v1/**                   — REST endpoints
prisma/{schema.prisma,seed.ts}      — domain model + demo seed
README.md                           — public-facing (keep premium; owner asks for aesthetic simplicity)
```

## 6. Conventions & owner preferences

- Code style: strict TS, ES6 imports, shadcn/ui primitives, `sonner` toasts, stone/amber palette (avoid blue/indigo), mobile-first responsive, sticky footer rule N/A (app shell), 44px touch targets.
- Every milestone: `bun run lint` → restart dev server → curl-test new endpoints → update this file → **commit & push to GitHub** → update repo About via GitHub API if warranted.
- Owner protocol: push regularly; **before running low on capacity, notify owner and hand over this file + a continuation prompt** so another agent can resume.
- Honesty rule for owner's CV: never claim the platform is finished or has clients; it is an in-progress professional build.
