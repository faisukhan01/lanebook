<div align="center">

# Lanebook

**Freight Operations & Carrier Portal Platform**

*One auditable system of record for the shipment lifecycle — quote, booking, rate confirmation, tracking, proof of delivery.*

`Next.js 16` · `TypeScript` · `Node.js` · `PostgreSQL (Neon)` · `Prisma` · `REST APIs & Webhooks` · `In-House Workflow Engine`

</div>

---

## What is Lanebook

Lanebook is a freight/TMS-style operations platform with three portals covering the entire shipment lifecycle:

| Portal | Who it serves | What it does |
|---|---|---|
| **Customer Portal** | Shippers & retailers | Request quotes, review pricing, accept-to-book, track freight live, full audit timeline |
| **Ops Console** | Freight operations teams | Quote queue with margin pricing, lifecycle control tower, live event stream, shipment state machine |
| **Carrier Portal** | Trucking companies | Assigned tenders, GPS-tracked loads, load revenue (document onboarding lands in Slice 2) |

Every state change — booking, dispatch, pickup, transit, delivery, POD — is written to an **immutable event stream** that powers live status, notifications, and a fully auditable history.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Next.js 16 App Router (TypeScript)                             │
│  ├── SPA Portals — customer / carrier / ops console (shadcn/ui) │
│  ├── REST API v1 — /api/v1/* (JWT auth, RBAC, Zod validation)   │
│  └── Webhook-ready ingestion — signed, idempotent endpoints     │
│                                                                 │
│  In-House Workflow Engine (PostgreSQL-native)                   │
│  ├── Transactional outbox — domain events commit atomically     │
│  ├── FOR UPDATE SKIP LOCKED claiming — safe concurrent workers  │
│  ├── Exponential backoff + full jitter retries                  │
│  └── Dead-letter quarantine — poison jobs never lost            │
│                                                                 │
│  PostgreSQL (Neon) — pooled runtime + direct migration URL      │
└─────────────────────────────────────────────────────────────────┘
```

### Engineering principles

- **Server-validated state machine** — illegal lifecycle jumps are rejected at the API layer (`src/lib/domain/lifecycle.ts`), never just hidden in the UI
- **Optimistic locking** on every status transition — concurrent actors cannot double-transition a shipment
- **Role-scoped data** — customers never see cost-side rates; carriers only see their assigned freight; enforcement lives in the API, not the UI
- **Transactional outbox** — business writes and their downstream jobs (notifications, future webhooks/extraction) commit in one transaction, so nothing is lost and nothing phantom-ships
- **Envelope-based API** — consistent `{ data, meta }` / `{ error: { code, message } }` contract across every endpoint

## REST API (v1)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | public | JWT session (httpOnly cookie) |
| `POST` | `/api/v1/auth/logout` | session | Clear session |
| `GET` | `/api/v1/auth/me` | session | Current user + org links |
| `GET` / `POST` | `/api/v1/quotes` | customer / admin | Role-scoped list · submit request |
| `GET` | `/api/v1/quotes/:id` | scoped | Quote detail |
| `POST` | `/api/v1/quotes/:id/price` | admin | Price & issue (auto-margin) |
| `POST` | `/api/v1/quotes/:id/accept` | customer | Accept → atomically books shipment |
| `POST` | `/api/v1/quotes/:id/decline` | customer | Decline with reason |
| `GET` | `/api/v1/shipments` | scoped | Role-scoped shipment list |
| `GET` | `/api/v1/shipments/:id` | scoped | Detail + events + GPS pings + docs |
| `POST` | `/api/v1/shipments/:id/advance` | admin | Validated lifecycle transition |
| `GET` / `PATCH` | `/api/v1/notifications` | session | Feed · mark-all-read |
| `GET` | `/api/v1/admin/overview` | admin | Live ops KPIs |

## Data model

`User` (RBAC: admin / customer / carrier) · `Customer` · `Carrier` + `CarrierDocument` (compliance with expiry) · `Quote` → `Shipment` (lifecycle state machine) · `ShipmentEvent` (immutable audit stream) · `TrackingPing` (idempotent by device event ID) · `ShipmentDocument` + `Extraction` (AI pipeline, Slice 4) · `RateConfirmation` · `Job` + `OutboxEvent` (workflow engine) · `Notification` · `AuditLog` · `IdempotencyKey`

## Local development

```bash
# 1. Configure environment (PostgreSQL + JWT secret)
cp .env.example .env   # then fill in your values

# 2. Install & push schema
bun install
bun run db:push

# 3. Seed demo data (3 portals, quote pipeline, shipments with GPS history)
bun run db:seed

# 4. Run
bun run dev
```

### Demo accounts

| Portal | Email | Password |
|---|---|---|
| Ops console | `admin@lanebook.io` | `Lanebook!2025` |
| Customer | `demo@meridianfoods.com` | `Customer!2025` |
| Carrier | `dispatch@ridgelinetransport.com` | `Carrier!2025` |

> Demo credentials are for the seeded preview only — production deployments provision real users.

## Roadmap

- **Slice 2** — Carrier onboarding: profiles, document upload with expiry tracking, approval workflow, rate confirmations (accept/decline by carrier)
- **Slice 3** — GPS tracking webhook: HMAC-signed, idempotent ping ingestion (`POST /api/v1/webhooks/tracking`), device simulator, outbound customer webhooks with retry + DLQ
- **Slice 4** — AI document desk: LLM extraction of BOL / invoice / rate confirmation into validated JSON, confidence scoring, human-in-the-loop exception queue, payout settlements
- **Infra** — Dockerfile, GitHub Actions CI/CD, AWS deployment runbook

## License

Private project — all rights reserved.
