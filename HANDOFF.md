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
2. **Neon credentials live in `.env`** (gitignored). `DATABASE_URL` = pooled (`-pooler` host) for runtime; `DIRECT_URL` = direct host for migrations (`directUrl` in schema). `JWT_SECRET` also in `.env`.
3. **UI constraint:** the user's preview only serves `/` — all portals are a client-side SPA in `src/app/page.tsx` (Zustand view routing). API routes under `/api/v1/*` are fine.
4. **Dev server:** port 3000 only. Restart with: `pkill -f "next dev"; cd /home/z/my-project && (nohup bun run dev > /dev/null 2>&1 &)`. Logs: `/home/z/my-project/dev.log`.
5. **Workflow engine** starts via `src/instrumentation.ts` → `startEngine()` — a fresh server start is required after creating/editing it (a running server won't pick it up).
6. **Git push** uses remote `origin` with token embedded (`x-access-token:<TOKEN>`). Never commit `.env` or tokens. `.gitignore` excludes sandbox infra (`examples/`, `mini-services/`, `.zscripts/`, `skills/`, `download/`, `upload/`, `tests/`, `db/`, `Caddyfile`).
7. **Do not run `bun run build`** (sandbox limitation). Use lint + dev server + browser verification.

## 3. Build state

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
