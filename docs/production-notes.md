# Production notes (talking points)

Short answers to "what would you change for production?". The checklist lives in
[`PRODUCTION.md`](PRODUCTION.md), and Tier 1 is implemented.

## Making in-flight runs survive a restart

Today a run interrupted by a restart is marked **failed / INTERRUPTED** by the reaper. It's safe
(never stuck "running"), but the user has to retry. To resume instead:

- **Checkpoint every step.** Store each model call and tool result in `agent_steps (run_id, seq,
kind, payload)` as the run progresses.
- **Lease and re-enqueue.** The worker renews a lease while running. When the lease expires, the
  reaper re-enqueues the run (instead of failing it) with a bounded retry count.
- **Resume.** The new worker rebuilds the message history from the stored steps and continues from
  the last completed one.
- **Idempotent tools.** Side-effecting tools take a key `(run_id, tool_call_id)`, so a replayed
  `schedule_action` returns the existing schedule. `web_search` is read-only.

It's out of scope here because it needs the step table, replay logic and idempotency on every
tool, all for a case the brief explicitly allows to fail visibly.

## Scaling the scheduler

pg-boss on Postgres handles thousands of jobs per minute (SKIP LOCKED, partitioned job tables).
Beyond that, or for multi-day workflows, move delivery to **SQS** (delay plus DLQ) or **Temporal**
(durable workflows). What stays the same: `agent_runs` as the source of truth, the atomic claim,
and the unique-result index. Those layers are what make delivery "at least once" safe.

## Postgres in production

- Managed Postgres (RDS / Cloud SQL / Azure Flexible Server) with PITR backups and tested restores.
  Read replicas aren't needed at this size.
- Connection pooling via **PgBouncer**. API queries work in transaction pooling. Keep pg-boss
  workers on session pooling or direct connections, because pg-boss uses session features
  (advisory locks, optional LISTEN/NOTIFY).
- Size pools per role (`DB_POOL_MAX`): the API pods and workers already have separate values in
  `k8s/`.

## High availability and multi-region

API and workers are stateless and scale horizontally behind readiness probes. Postgres is the
single source of truth and the main HA concern: run a multi-AZ primary with automatic failover.
Multi-region would mean a regional primary plus failover, not active-active writes.

## Security in production

- Secrets in a secret manager (AWS Secrets Manager / Vault) synced to the cluster, never env files.
  Rotate keys. Only workers need the Gemini and Tavily keys, so split the shared `app-secrets`
  into per-role Secrets (today API pods receive them too).
- WAF or ingress rate limiting in front, and a shared rate-limit store.
- Dependency and image scanning in CI (`pnpm audit` already runs; add Trivy or Grype for images).
- Audit log for auth events (joins, logins, failures).
- Egress allow-list: workers may reach only the LLM and search provider.
- Prompt injection: the current defences are a data-not-instructions prompt, no scheduling from
  scheduled runs, a per-run cap and validated tool inputs. Next would be output filtering and
  human confirmation for side-effecting tools.

## LLM provider risk

The AI SDK abstracts the provider, so switching models or adding a fallback model is a config
change. Timeouts, one retry and error classification exist. Add a **circuit breaker**: after N
consecutive provider failures, fail fast for a cool-down period instead of making every run wait
for its timeout. Pin model versions; the `-latest` aliases moved under load during development.

## Deployment

Rolling deploys gated on readiness. Readiness fails during shutdown and pods drain before closing.
Migrations run as a Job before rollout and must be **backward-compatible** (expand → migrate →
contract), so old and new pods can run side by side. Workers finish in-flight jobs within the
graceful-stop timeout. Anything cut off is repaired by the reaper.

## Cost

Each run logs its token usage (`inputTokens`, `outputTokens`). The next steps are aggregating it
per user, per-user budgets (Further improvements #4), and alerts on spend anomalies.
