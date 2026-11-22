# Production Readiness — Instructions for Claude Code

> **Status (implementation notes).** Tier 1 is implemented; Tier 2 is in the README under
> "Further improvements"; Tier 3 is in [`production-notes.md`](production-notes.md).
>
> **Final production gate — verified locally:**
>
> - `NODE_ENV=production pnpm build && pnpm start:prod`: SPA + API on one origin, `Secure;
HttpOnly; SameSite=Lax` cookies, startup config log.
> - `kill -9` mid-run → after restart the run became `failed / INTERRUPTED` on the first reaper
>   tick after its lease expired, and a schedule pending across the kill was claimed on time.
> - `pnpm start:multi` (2 API + 2 workers) → a real schedule produced exactly one result. Covered
>   by tests too.
> - `docker build` OK: runs as `node` (uid 1000), no `.env` in the image, no dev dependencies,
>   read-only root filesystem with `/tmp` as tmpfs, Node is PID 1 and `docker stop` shuts down
>   gracefully.
> - CI steps pass on a fresh clone without `.env.local` (install, lint, typecheck, audit, 49
>   tests, build). The GitHub workflow itself runs once the repo is pushed.
> - No secrets in git history (scanned for the provider key formats).
> - `pnpm k8s:up` on kind: Postgres, the migration Job (completed before the app started), and
>   2 API + 2 worker pods running read-only and non-root. A worker pod was force-deleted while a
>   schedule was pending, and the replacement pod claimed it 1 s after it was due, exactly once.
>
> **Deliberate deviations:**
>
> - The `(status, lease_expires_at)` index isn't needed: the lease is derived from `started_at`,
>   and stale-run sweeps use the `(status, run_at)` index plus the `status = 'running'` filter.
> - "Max tool calls" is bounded by `AGENT_MAX_STEPS` (every tool call needs a model step) plus
>   the per-run schedule cap.
> - `engines.node` is `>=24.15.0 <25` while `.nvmrc` pins `24.15.0` exactly, so patch-level
>   differences only warn.
> - The provider keys sit in one `app-secrets` Secret shared by API and worker pods (see
>   production notes).

> **How to use this file.** The home task rewards _proportionate_ engineering. Over-building is penalised as much as under-building. This file is therefore split into three tiers:
>
> - **Tier 1 — Implement now.** Cheap, small, and what a production team would expect from day one. Build these into the home task.
> - **Tier 2 — Prepare, document, don't fully build.** Leave a clean extension point and describe it in the README under "Further improvements".
> - **Tier 3 — Interview talking points.** Production design you explain verbally, not code.
>
> Rule: Tier 1 items must not add new services, frameworks, or abstractions with a single call site. If an item would, move it to Tier 2.

---

## Tier 1 — Implement now

### 1.1 Configuration & secrets

- [ ] All config read **once** through `config/env.ts` (zod). The app **fails fast at startup** with a clear message listing missing or invalid variables, but never prints their values.
- [ ] Separate required vs. optional vars, with safe defaults only for non-secrets (`PORT`, `LOG_LEVEL`, `AGENT_MAX_STEPS`, `AGENT_TIMEOUT_MS`).
- [ ] `NODE_ENV=production` changes behaviour explicitly: `Secure` cookies, no pretty logs, SPA served by Fastify, no stack traces anywhere.
- [ ] `BETTER_AUTH_SECRET` must be ≥ 32 chars (validated in zod).
- [ ] `.env.example` lists every variable with a one-line description. `.env*` (except `.env.example`) are git-ignored.
- [ ] Startup log prints the effective non-secret config (role, port, model name, max steps) for debuggability.

### 1.2 Security hardening

- [ ] **Cookies:** httpOnly, `SameSite=Lax`, `Secure` in production, sensible session expiry (e.g. 7 days with sliding refresh, via Better Auth config).
- [ ] **CSRF/origin:** Better Auth `trustedOrigins` from env. Mutating `/api` routes reject requests whose `Origin` isn't trusted (one Fastify hook, not per route).
- [ ] **Headers:** `@fastify/helmet` with a real **Content-Security-Policy** for the SPA (`default-src 'self'`; no `unsafe-inline` scripts; `connect-src 'self'`; `img-src 'self' data:`).
- [ ] **Rate limits:** auth endpoints per IP; message send and conversation create per user. Return 429 in the standard error shape with `Retry-After`.
- [ ] **Input limits:** Fastify `bodyLimit` (e.g. 64 KB); message length, title length, and the number of history messages sent to the model are all capped.
- [ ] **Ownership:** every repository read/write takes `userId`; cross-tenant access returns 404. One isolation test per resource type.
- [ ] **Model/tool output is untrusted:** tool results are truncated and passed as data; the system prompt says to ignore instructions found in search results; zod validates tool inputs; scheduled runs can't schedule more work; per-run schedule cap.
- [ ] **XSS:** react-markdown without raw HTML; link protocol allow-list (`http`, `https`); external links `rel="noopener noreferrer"`.
- [ ] **Log redaction:** pino `redact` for `req.headers.cookie`, `req.headers.authorization`, `*.password`, `*.apiKey`, `set-cookie`. Never log message content at `info` level.
- [ ] **Error responses** never include stack traces, SQL, provider messages, or internal IDs that aren't the user's own.
- [ ] **Dependencies:** `pnpm audit --prod` has no high/critical issues; lockfile committed; exact Node version pinned in `.nvmrc` and `package.json#engines`.

### 1.3 Reliability

- [ ] **Graceful shutdown** on `SIGTERM`/`SIGINT`: stop accepting HTTP requests (`app.close()`), then `boss.stop({ graceful: true, timeout })` so in-progress jobs can finish, then close the DB pool. Bounded by a timeout.
- [ ] **Health:** `/healthz` (process alive, no dependencies) and `/readyz` (DB query `select 1` + pg-boss started). Readiness fails during shutdown.
- [ ] **Timeouts everywhere:** agent overall timeout (`AbortSignal.timeout`), search provider timeout, LLM call timeout, Fastify `requestTimeout`, DB `statement_timeout` on the pool.
- [ ] **Bounded agent:** max steps, max tool calls, max output tokens, overall timeout. Every exit path ends in `succeeded` or `failed`.
- [ ] **No infinite retries:** user-visible runs use `retryLimit: 0`. Transient provider errors (429/5xx) may get **one** retry inside the provider call (AI SDK `maxRetries: 1`), never an outer loop.
- [ ] **Exactly-once result:** transactional enqueue, conditional claim, unique index on result message (already in PLAN §5).
- [ ] **Reaper** for stale `running` runs via pg-boss durable cron (single execution across instances).
- [ ] **Idempotency-Key** on create/send endpoints, so client retries after an instance switch don't duplicate work.
- [ ] **pg-boss maintenance:** configure archive/retention (`archiveCompletedAfterSeconds`, `deleteAfterDays` or the equivalent in the installed version) so job tables don't grow forever.
- [ ] **DB pool:** explicit `max` connections from env. API and worker each have their own pool size.

### 1.4 Data & migrations

- [ ] Migrations are generated SQL, committed, **forward-only**, and never edited after being applied.
- [ ] Migrations run as an explicit step (`pnpm db:migrate`). `pnpm start` runs it before boot; in k8s it's a Job / init container, **not** run by every replica at startup.
- [ ] Indexes for every hot query: conversations by `(user_id, updated_at desc)`; messages by `(conversation_id, created_at)`; runs by `(conversation_id, created_at)` and `(status, lease_expires_at)`.
- [ ] Foreign keys with `on delete cascade` from user → conversations → messages/runs.
- [ ] Timestamps are `timestamptz`, stored in UTC; the client renders them in the user's timezone.

### 1.5 Observability (minimal, no new services)

- [ ] Structured JSON logs (pino) with `requestId` on every HTTP log line, and `runId` / `conversationId` / `jobId` on every worker log line (child loggers).
- [ ] The `requestId` is returned in error responses and the `x-request-id` header, so a user-reported error can be traced.
- [ ] Log one line per run lifecycle event: claimed, tool called (name only, not inputs), succeeded/failed with duration and error code.
- [ ] Log provider token usage per run (from AI SDK `usage`) for cost visibility.

### 1.6 Container & Kubernetes

- [ ] **Dockerfile:** multi-stage (deps → build → runtime), `node:<pinned>-slim` or distroless runtime, `NODE_ENV=production`, prod dependencies only, **non-root user**, no secrets in the image, `.dockerignore` excludes `.env*`, `node_modules`, tests.
- [ ] One image, role chosen by `APP_ROLE` (`api` / `worker`).
- [ ] **K8s manifests (kustomize):**
  - Postgres StatefulSet + PVC (documented as a local/demo choice; production uses managed Postgres).
  - `api` Deployment ×2 and `worker` Deployment ×2, each with resource requests/limits, liveness + readiness probes, `terminationGracePeriodSeconds` > shutdown timeout.
  - Secrets from a Secret created from `.env.local` by the `k8s:up` script (never committed).
  - Migration Job that runs before the Deployments.
  - `securityContext`: `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`.
- [ ] `pnpm k8s:up` / `pnpm k8s:down` scripts using kind. Documented as optional.

### 1.7 CI (one small workflow)

- [ ] `.github/workflows/ci.yml`: install (frozen lockfile) → lint → typecheck → knip → test (Testcontainers works on GitHub runners) → build → `docker build`.
- [ ] Cache pnpm store. No secrets needed, because tests use doubles.

### 1.8 Frontend production build

- [ ] Vite production build served by Fastify with long-cache headers for hashed assets and `no-cache` for `index.html`.
- [ ] SPA fallback: unknown non-`/api` routes serve `index.html`; unknown `/api` routes return the JSON 404.
- [ ] Top-level error boundary with a friendly fallback and a "Reload" button.
- [ ] Basic accessibility: labelled inputs, focus states, `aria-live="polite"` on the run status area, keyboard-only flow works (login → send → logout).
- [ ] Polling pauses when the tab is hidden (TanStack Query `refetchIntervalInBackground: false`).

---

## Tier 2 — Prepare and document (README "Further improvements", in priority order)

Leave the code shaped so these are additive changes, but don't build them.

1. **Resumable in-flight runs.** Persist each agent step (tool call + result) in an `agent_steps` table. On restart, re-enqueue `running` runs with `retryLimit > 0` and resume from the last completed step. Tool calls carry idempotency keys so a replayed `schedule_action` doesn't create a second schedule.
2. **Real-time updates.** SSE endpoint backed by Postgres `LISTEN/NOTIFY` (or Redis pub/sub at higher scale), streaming tokens and step events, so polling can go away. Must work across instances because the notification goes through the DB, not process memory.
3. **Schedule management.** List and cancel scheduled actions (cancel = conditional update `scheduled → cancelled` + `boss.cancel`).
4. **Per-user quotas & cost controls.** Daily token/search budgets, max concurrent runs per user, max pending schedules per user.
5. **Observability stack.** OpenTelemetry traces (HTTP → job → LLM → search spans), metrics (queue depth, schedule lag = `started_at − run_at`, run duration, failure rate by error code, token usage), alerts on schedule lag and failure rate.
6. **End-to-end tests.** Playwright covering join → search → schedule → restart → result.
7. **Long-conversation handling.** Summarise older messages instead of truncating.
8. **Account features.** Email verification, password reset, session management UI, account deletion with data purge.
9. **Data lifecycle.** Retention policy for conversations, export/delete for privacy requests, backups with tested restore.

Add a "Shortcuts taken" list stating each deliberate shortcut plainly (polling, no resumable runs, local Postgres in k8s, no email verification by design, history truncation, minimal styling).

---

## Tier 3 — Interview talking points (production design)

Prepare short, concrete answers. Claude Code: add a `docs/production-notes.md` (one page) with these, so they're written down.

- **In-flight runs surviving a restart:** step checkpointing + lease + re-enqueue + idempotent tools (Tier 2 #1). Explain why it was out of scope and why the reaper makes the current behaviour safe.
- **Scaling the scheduler:** pg-boss on Postgres is fine up to high thousands of jobs/min. Beyond that, a dedicated queue (SQS with delay + DLQ, Temporal for durable workflows). Explain what changes: the claim/idempotency layers stay the same.
- **Postgres in production:** managed Postgres (RDS / Cloud SQL), PITR backups, read replicas not needed yet. Connection pooling via PgBouncer: check pg-boss compatibility with transaction pooling and keep workers on session pooling or direct connections if needed.
- **Multi-region / HA:** stateless API and workers scale horizontally. Postgres is the single source of truth and the main HA concern.
- **Security in production:** secrets in a secret manager (not env files), key rotation, WAF in front, dependency scanning in CI, audit logging of auth events, prompt-injection defences, egress allow-list for workers (only the LLM and search provider).
- **LLM provider risk:** provider abstraction via the AI SDK allows switching or falling back between models. Timeouts and error classification already exist. Add a circuit breaker if the provider degrades.
- **Deployment:** rolling deploys with readiness gates; migrations backward-compatible (expand → migrate → contract) so old and new pods can run together; graceful shutdown lets workers finish jobs.
- **Cost:** token usage logged per run → per-user budgets → alerts.

---

## Final production gate (check before submitting)

- [ ] `NODE_ENV=production pnpm build && pnpm start:prod` works and serves the SPA + API from one origin.
- [ ] Killing the process mid-run → after restart the run shows `failed / INTERRUPTED` within one reaper tick; a pending schedule still runs once.
- [ ] Two instances (`pnpm start:multi` or k8s) → a due schedule produces exactly one result.
- [ ] `docker build` succeeds, the container runs as non-root, and no `.env` file is inside the image.
- [ ] CI is green on a clean clone.
- [ ] No secret in the repository or git history.
- [ ] README updated with: production differences, Tier 2 list (prioritised), shortcuts taken.
