# Lanebook TMS — AWS Deployment Runbook

Audience: the person deploying Lanebook TMS to AWS. Current production runs on
**Vercel + Neon** (the $0-cost path); this runbook covers the self-managed AWS
path for portfolios, clients who require AWS, or scale-out.

---

## 0. Architecture

```
                       ┌────────────────────────────┐
GitHub push ──► CI ──► │  Container image (ECR)     │
                       └──────────┬─────────────────┘
                                  ▼
                    ┌──────────────────────────┐
   Users ──HTTPS──► │  App Runner / ECS Fargate │──► Next.js standalone
                    │  (2+ instances, TLS)      │    (server.js, port 3000)
                    └──────────┬───────────────┘
                               ▼
                    ┌──────────────────────────┐
                    │  PostgreSQL (Neon or RDS) │  + S3 (docs, optional)
                    └──────────────────────────┘
```

Key runtime facts that shape the deployment:

- The app is a single Next.js standalone server (`server.js`, port 3000),
  built by the repo's `Dockerfile` (target `runner`).
- The in-house workflow engine (job claiming via `FOR UPDATE SKIP LOCKED`,
  transactional outbox, 15s tick) is **multi-instance safe** — you can run
  2+ app containers behind a load balancer without double-processing.
- Database: **Neon PostgreSQL** (serverless, has a free tier) or **RDS
  Postgres** if the client demands everything-in-AWS. Schema lives in
  `prisma/schema.prisma` (`DATABASE_URL` pooled + `DIRECT_URL` for migrations).
- Health probe: `GET /api` (DB-free liveness; use for ALB/App Runner checks).
- Secrets required: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`,
  `WEBHOOK_SIGNING_SECRET`, `AI_API_KEY` (Gemini free tier — see
  `.env.example`).

---

## 1. Prerequisites

1. AWS account + IAM user with `AdministratorAccess` (or scoped ECR/AppRunner/ECS/S3/SSM).
2. AWS CLI v2 installed and configured (`aws configure`).
3. Docker Desktop or dockerd running locally.
4. A PostgreSQL database reachable from the VPC (Neon recommended — free tier,
   no AWS infra to manage; see §5 for RDS alternative).

---

## 2. Option A — AWS App Runner (simplest, recommended first)

App Runner builds/deploys the container and gives you TLS + a public URL with
zero cluster management.

### 2.1 Push the image to ECR

```bash
AWS_REGION=us-east-1
AWS_ACCOUNT_ID=123456789012
REPO=lanebook-tms

aws ecr create-repository --repository-name $REPO --region $AWS_REGION
aws ecr get-login-password --region $AWS_REGION \
  | docker login --username AWS --password-stdin $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com

docker build --target runner -t $REPO .
docker tag $REPO:latest $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/$REPO:latest
docker push $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/$REPO:latest
```

### 2.2 Store secrets in SSM Parameter Store

```bash
for KEY in DATABASE_URL DIRECT_URL JWT_SECRET WEBHOOK_SIGNING_SECRET AI_API_KEY; do
  aws ssm put-parameter \
    --name "/lanebook/prod/$KEY" \
    --type SecureString \
    --value "REPLACE_ME" \
    --region $AWS_REGION
done
```

(Or use Secrets Manager; App Runner references Secrets Manager ARNs directly,
SSM via a service role with `ssm:GetParameters` on `/lanebook/prod/*`.)

### 2.3 Create the service

Console: **App Runner → Create service → Container registry → ECR** with:

| Setting | Value |
|---|---|
| Port | `3000` |
| CPU / Memory | 0.25 vCPU / 0.5 GB (bump later if needed) |
| Health check path | `/api` |
| Auto deployments | ECR image on push (via pipeline) or connect GitHub |
| Environment vars | the 5 secrets from §2.2 |

CLI equivalent:

```bash
aws apprunner create-service \
  --service-name lanebook-tms \
  --source-configuration '{
    "ImageRepository": {
      "ImageIdentifier": "'$AWS_ACCOUNT_ID'.dkr.ecr.'$AWS_REGION'.amazonaws.com/lanebook-tms:latest",
      "ImageRepositoryType": "ECR",
      "ImageConfiguration": {
        "Port": "3000",
        "RuntimeEnvironmentVariables": {
          "NODE_ENV": "production"
        }
      }
    },
    "AutoDeploymentsEnabled": true
  }' \
  --instance-configuration '{
    "Cpu": "0.25 vCPU",
    "Memory": "0.5 GB",
    "InstanceRoleArn": "arn:aws:iam::'$AWS_ACCOUNT_ID':role/lanebook-apprunner-role"
  }' \
  --health-check-configuration '{"Protocol":"HTTP","Path":"/api","Interval":10,"Timeout":5,"HealthyThreshold":1,"UnhealthyThreshold":5}'
```

First deploy takes ~5 minutes. App Runner returns a
`https://xxxx.awsapprunner.com` URL with TLS — point CloudFront/Route 53 at it
for a custom domain (App Runner → Custom domains → add + DNS CNAME validation).

### 2.4 Run migrations

App Runner doesn't run one-off jobs natively. Two clean patterns:

- **Pattern 1 (simple):** locally, with `DATABASE_URL` pointed at prod
  `DIRECT_URL`: `bunx prisma db push --accept-data-loss`. Fine for this scale.
- **Pattern 2 (clean):** CodeBuild one-off job that runs the `migrator`
  Docker target against prod (same image, no local DB access needed).

`prisma db push` is idempotent for unchanged schemas — safe to re-run on
every release.

---

## 3. Option B — ECS Fargate + ALB (scalable, production-grade)

Use when you need autoscaling, blue/green deploys, or everything-in-AWS.

1. **Cluster:** ECS → Create cluster → Fargate (`lanebook-prod`).
2. **Task definition** (awsvpc network mode):
   - Container: image from ECR, port 3000.
   - Secrets: `secrets` array mapping SSM ARNs → env var names.
   - Task role: `ssm:GetParameters` on `/lanebook/prod/*`.
   - Health check: container-level (`/api`) + ALB target group on `/api`.
   - Log driver: `awslogs` → CloudWatch group `/lanebook/app`.
3. **ALB:** internet-facing, HTTPS:443 with an **ACM certificate** (DNS
   validated), target group HTTP:3000, health check path `/api`.
4. **Service:** desired count 2 (workflow engine is SKIP-LOCKED — safe),
   rolling deploy, circuit breaker rollback enabled.
5. **Migrations:** run the same `migrator` image as a one-off ECS task
   (`run-task` with `overrides.command`) before the new revision goes live.
6. **Autoscaling:** target-tracking on ALB requests per target (e.g. 500
   req/target), min 2 max 6.

---

## 4. Option C — EC2 + docker compose (cheapest AWS path)

Matches `docker-compose.yml` in-repo, one box:

```bash
sudo dnf install -y docker git   # Amazon Linux 2023
sudo systemctl enable --now docker
git clone https://github.com/faisukhan01/lanebook.git && cd lanebook
JWT_SECRET=$(openssl rand -base64 32) WEBHOOK_SIGNING_SECRET=$(openssl rand -base64 24) \
  docker compose up -d --build
```

- Put **Caddy** or an ALB in front for TLS; open security-group 80/443 only.
- DB lives in the compose volume — add nightly `pg_dump` to S3 via cron:
  `pg_dump ... | aws s3 cp - s3://lanebook-backups/$(date +%F).sql`.
- Migrations run automatically (`migrate` service) on every `up`.

---

## 5. Database choice

| | Neon (recommended) | RDS Postgres |
|---|---|---|
| Free tier | Yes (0.5 GB) | 12-month free tier (db.t3.micro) |
| Branching/preview envs | Yes | No |
| Ops burden | None | Patches, backups, monitoring |
| Connection | pooled URL for app, direct URL for migrations | same URL for both |

Use `?sslmode=require` and Neon's **pooled** URL in `DATABASE_URL`;
`DIRECT_URL` uses the non-pooled endpoint (Prisma CLI only).

---

## 6. AI extraction environment

Set in the container/secret store (see `.env.example`):

```
AI_API_KEY=<Google AI Studio key — free tier, vision-capable, no card>
# optional pins:
# AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
# AI_MODEL=gemini-3.8-flash
```

No paid Z.AI balance is required; the Z.AI vars are an optional fallback.

---

## 7. Post-deploy verification checklist

1. `curl -s https://<host>/api` → `{"status":"ok",...}`.
2. Log in with each demo role (admin / customer / carrier) — cookie sets.
3. Create quote → accept → shipment appears (Slice 1 golden path).
4. Upload a BOL on a shipment → extraction completes (Gemini call OK) or
   lands in NEEDS_REVIEW with `text-fallback` engine (DB reachable, AI
   blocked — check `AI_API_KEY`).
5. File a POD → settlement accrued → admin mark-paid → carrier portal shows
   the payout (Slice 4 settlement path).
6. Simulate a GPS ping (admin → shipment detail) → status advances.
7. CloudWatch/logs: watch for `workflow engine` boot line and dead-letter
   warnings.

---

## 8. Operations

- **Logs:** CloudWatch `/lanebook/app` (App Runner: built-in console/CLI).
- **Dead-letter handling:** `Job` table rows with `status=DEAD` — inspect
  `lastError`, fix cause, `UPDATE "Job" SET status='QUEUED' WHERE id=...`.
- **Rollback (App Runner):** redeploy previous ECR image tag — keep `:vN`
  tags alongside `:latest`. (ECS: CodeDeploy blue/green or previous task-def
  revision.)
- **Backups:** Neon point-in-time (free) or RDS automated snapshots; compose
  path uses the nightly `pg_dump` to S3 from §4.
- **Costs:** App Runner ~$5–15/mo at demo traffic; Fargate+ALB ~$30+/mo;
  EC2 t3.small ~$15/mo. Vercel+Neon remains **$0** — use AWS when a client
  or requirement demands it.
