# ─────────────────────────────────────────────────────────────────────────────
# Lanebook TMS — production image (multi-stage, bun + Next.js standalone)
#
# Targets:
#   deps     — full dependency install (base for migrator/builder)
#   migrator — deps + prisma schema; runs `prisma db push` (docker-compose)
#   builder  — full source; produces .next/standalone (static+public inlined)
#   runner   — slim runtime with ONLY the standalone server (small image)
#
# Build:  docker build --target runner -t lanebook-tms .
# Run:    docker run -p 3000:3000 --env-file .env lanebook-tms
# ─────────────────────────────────────────────────────────────────────────────

# ── deps ─────────────────────────────────────────────────────────────────────
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ── migrator (one-shot schema sync for docker-compose) ───────────────────────
FROM deps AS migrator
COPY prisma ./prisma
# DATABASE_URL / DIRECT_URL are injected by the compose service env.
CMD ["bunx", "prisma", "db", "push", "--accept-data-loss"]

# ── builder ──────────────────────────────────────────────────────────────────
FROM deps AS builder
WORKDIR /app
COPY . .
# Prisma client generation resolves datasource env() vars — dummy placeholders
# satisfy resolution; no database connection happens at build time.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV DIRECT_URL="postgresql://build:build@localhost:5432/build"
ENV NEXT_TELEMETRY_DISABLED=1
RUN bunx prisma generate && bun run build

# ── runner ───────────────────────────────────────────────────────────────────
FROM oven/bun:1-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
# `bun run build` already copied .next/static and public into the standalone dir.
COPY --from=builder /app/.next/standalone ./
EXPOSE 3000
CMD ["bun", "server.js"]
