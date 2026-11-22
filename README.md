# AI Agent — web search & durable scheduling

A small full-stack app for a tool-using AI agent. Users join, chat in a ChatGPT-style UI, and the
agent can **search the web** (answers cite numbered sources) and **schedule work for later**
("in 2 minutes, check NVIDIA news and report the trend"). The result is posted back into the same
conversation. Scheduled work survives restarts and runs exactly once, even with several instances.

**Stack:** React + TypeScript (Vite, TanStack Query, Tailwind) · Node.js + TypeScript (Fastify,
Better Auth, Drizzle ORM, pg-boss, Vercel AI SDK) · PostgreSQL for everything · Gemini + Tavily.

---

## How to run

### Prerequisites

- **Node.js 24** (`.nvmrc`; `nvm use` picks it up) with **corepack** (bundled with Node).
- **Docker**, running. It provides Postgres for the app and for the tests.
- A **Gemini** API key and a **Tavily** API key (free tiers work). The tests need neither.

### Setup and start

```bash
cp .env.example .env.local   # then fill in the two API keys (or use the emailed .env.local)
npm start
```

`npm start` installs dependencies on first run (pnpm through corepack, which ships with Node), so
there's no separate install step. `pnpm start` does the same.

Open **http://localhost:3000**, join with any email and password (8+ chars), and try the example
prompts.

`pnpm start` starts Postgres in Docker on host port **54329**, so an existing local Postgres on
5432 doesn't clash. It then applies migrations, builds the web app and serves the web app and the
API from one origin. Stop with Ctrl+C. `pnpm infra:down` stops Postgres.

### Tests

```bash
npm test
```

Runs Jest against a real Postgres in a throwaway container (Testcontainers). Docker is needed,
but no API keys: the model and search provider are replaced by test doubles.

### Environment variables

Only the two keys are required. Everything else has a working default (see `.env.example`).

| Variable                                                      | Default                                                  | Purpose                                                       |
| ------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| `GOOGLE_GENERATIVE_AI_API_KEY`                                | — (required)                                             | Gemini API key                                                |
| `TAVILY_API_KEY`                                              | — (required)                                             | Tavily web search key                                         |
| `GEMINI_MODEL`                                                | `gemini-3.5-flash`                                       | Any Gemini model available to your key                        |
| `AGENT_MAX_STEPS` / `AGENT_TIMEOUT_MS`                        | `5` / `60000`                                            | Bounds on one agent run                                       |
| `PORT`, `APP_URL`, `TRUSTED_ORIGINS`                          | `3000`, `http://localhost:3000`, `http://localhost:5173` | Where the app is served and which browser origins may call it |
| `APP_ROLE`                                                    | `all`                                                    | `api`, `worker` or `all` (one process does both)              |
| `DATABASE_URL`, `DB_POOL_MAX`                                 | local Docker Postgres, `10`                              | Database                                                      |
| `BETTER_AUTH_SECRET`                                          | local-only default                                       | **Required in production** (≥ 32 chars)                       |
| `RATE_LIMIT_AUTH_PER_MINUTE` / `RATE_LIMIT_WRITES_PER_MINUTE` | `10` / `20`                                              | Per-IP auth / per-user write limits                           |
| `LOG_LEVEL`, `TRUST_PROXY`                                    | `info`, `false`                                          | Logging; set `TRUST_PROXY=true` behind a proxy                |

### Other ways to run (optional)

| Command                         | What it does                                                                                                                                                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                      | API with reload + Vite dev server on :5173                                                                                                                    |
| `pnpm start:multi`              | **2 API processes (:3000, :3001) + 2 workers** on one Postgres. Open either port: sessions, chats and schedules are shared, and each schedule still runs once |
| `pnpm build && pnpm start:prod` | Production mode (`NODE_ENV=production`). Requires `BETTER_AUTH_SECRET`                                                                                        |
| `pnpm docker:build`             | Builds the production image (`ai-agent:local`)                                                                                                                |
| `pnpm k8s:up` / `pnpm k8s:down` | Local Kubernetes on [kind](https://kind.sigs.k8s.io): Postgres, migration Job, 2 API + 2 worker pods. Needs `kind` and `kubectl`                              |

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React SPA<br/>polls while work is active"]
  end

  subgraph API["API instances (stateless, any number, any port)"]
    R["Fastify routes<br/>session · origin check · ownership · rate limits"]
  end

  subgraph Workers["Worker instances (any number)"]
    W["Agent-run worker<br/>atomic claim → agent → atomic complete"]
    A["Bounded agent loop<br/>max steps · timeout"]
    T1[web_search]
    T2[schedule_action]
    RP["Reaper (pg-boss cron)<br/>interrupted → failed<br/>overdue → re-send"]
  end

  subgraph PG["PostgreSQL — single source of truth"]
    D[("users · sessions<br/>conversations · messages<br/>agent_runs")]
    Q[("pg-boss jobs<br/>(delivery only)")]
  end

  UI -- "relative /api, session cookie,<br/>Idempotency-Key on writes" --> R
  R -- "one tx: message + run + job" --> D
  R --> Q
  Q -- "SKIP LOCKED fetch" --> W
  W -- "UPDATE … WHERE status IN (queued, scheduled)" --> D
  W --> A
  A --> T1 --> TV[(Tavily)]
  A --> LLM[(Gemini)]
  A --> T2 -- "one tx: scheduled run + delayed job" --> D
  T2 --> Q
  W -- "one tx: answer + run succeeded" --> D
  RP --> D
  RP --> Q
```

### Where state lives

All of it is in **Postgres**: users and sessions (Better Auth), conversations, messages (with
their sources), and `agent_runs`, one row per agent run, immediate or scheduled. API and worker
processes keep nothing in memory that matters. That's why any instance on any port can serve any
request, and why a restart loses no data. The browser only calls relative `/api/...` URLs. Reads
are retried with backoff, and writes carry an `Idempotency-Key`, so retrying after an instance
switch returns the original result instead of a duplicate.

**`agent_runs` is the source of truth for run state**: `queued → running → succeeded | failed`,
or `scheduled → running → …`. pg-boss jobs only _deliver_ a run id to some worker.

### How scheduled work survives a restart

- `schedule_action` writes the **scheduled run row and a delayed pg-boss job** (`startAfter`) in
  **one transaction**. Nothing waits in a process, a timer or a request.
- While everything is down, the row and the job sit in Postgres. On start, workers fetch every job
  whose time has passed, so a schedule that **came due while the app was down runs automatically**.
- If a job were ever lost, the **reaper** (pg-boss cron, every minute and at startup) finds
  `queued`/`scheduled` runs more than 60 s overdue and **re-sends** their job. The run row, not the
  queue, decides what must happen.
- Worker polling (every 2 s) only _wakes_ the fetch loop. It is never the source of truth.

Verified by tests ("came due while down", "job lost") and manually: every process was stopped
while a real one-minute schedule was pending, and after the restart it ran once, 1 s after it was
due.

### How concurrent instances avoid running or completing a schedule twice

Three independent layers, each enough on its own for its failure mode:

1. **Queue:** pg-boss fetches jobs with `FOR UPDATE SKIP LOCKED`, so one worker gets a given job.
2. **Atomic claim:** a worker runs a job only if
   `UPDATE agent_runs SET status='running' WHERE id=$1 AND status IN ('queued','scheduled') AND run_at <= now()`
   returns a row. Duplicate deliveries (re-sends, retries, two instances) lose the race and do
   nothing.
3. **Unique result:** a partial unique index allows one assistant message per run, and completion
   is a conditional update in the same transaction, so a second result cannot be stored.

Tests run two worker instances (two pg-boss clients) against duplicate jobs and a due schedule,
plus 10 simultaneous claims of one run, and assert exactly one result.

### Interrupted runs

A run cut off mid-flight by a restart is not resumed (see _Further improvements_). It is never
left "running forever", though: the reaper marks `running` runs older than the agent timeout
plus 30 s as **failed / INTERRUPTED**, which the UI shows as "interrupted by a server restart,
please try again".

### Agent and tools

- One `generateText` loop with **max steps** (default 5), a **hard timeout**, an output-token cap
  and one provider retry. Every path ends in `succeeded` or `failed`, and failures are never
  retried automatically. Errors map to a stable code (`MODEL_ERROR`, `RATE_LIMITED`, `TIMEOUT`,
  `STEP_LIMIT`, `INTERRUPTED`) and a user-safe message.
- **Tool registry** (`apps/server/src/agent/tools`): adding a tool means one file plus one line.
  Tools get their identity (user, conversation, run) from the run being executed, never from
  model output.
- **web_search** numbers results across the whole run, so the model's `[n]` citations match the
  "Sources (from web search)" list stored with the answer.
- **schedule_action** takes `delaySeconds` (preferred, because models convert relative times
  poorly) or an absolute `runAt`. The server enforces 30 s–7 days and at most 3 per run. Scheduled
  runs don't get this tool.
- Titles are AI-generated in parallel with the first answer, falling back to the first message.

### Security

- **Auth:** Better Auth (scrypt password hashing, DB sessions, httpOnly `SameSite=Lax` cookies,
  `Secure` in production, 7-day sliding expiry).
- **Ownership:** every repository query is scoped by `user_id`. Another user's conversation
  returns 404, exactly like a missing one. Messages, runs, schedules and results are only reachable
  through their conversation. Tests check that another user can't list, read or post into it.
- **CSRF:** every mutating `/api` request must come from a trusted `Origin`. This also covers
  Better Auth's own endpoints, whose built-in check is skipped when no session cookie exists.
- **Untrusted model and tool output:** tool inputs are validated with zod. Search snippets are
  truncated and passed as data, and the prompt says never to follow instructions in them.
  Markdown renders without raw HTML, and only `http(s)` links are clickable
  (`rel="noopener noreferrer"`).
- **Other protections:**
  - Helmet with a strict CSP (`default-src 'self'`, no inline scripts).
  - Rate limits: auth per IP, writes per user.
  - Body and input size limits.
  - The SQL builder everywhere; `sql.raw` is banned by lint.
  - Secrets come only from env and are redacted in logs.
  - Error responses never include stacks, SQL or provider messages.

### Key decisions and trade-offs

| Decision                                                 | Why                                                                                                  | Trade-off                                                                      |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **pg-boss on Postgres**, not Redis/BullMQ                | No extra broker. Jobs can be written in the same transaction as the run row                          | Throughput ceiling far above this app's needs (see `docs/production-notes.md`) |
| **Run table as source of truth**, queue as delivery      | Correctness never depends on queue internals. A reaper can repair lost jobs                          | A little more code than trusting the queue alone                               |
| **Polling** for live updates                             | Stateless, works across instances and ports, nothing to keep in sync                                 | Up to ~1.5 s latency and no token streaming                                    |
| **Better Auth**                                          | Mature auth, hashing and sessions. No custom crypto                                                  | Mounted via a small Fastify adapter (no official plugin)                       |
| **Tavily** behind a `SearchProvider` interface           | Gemini's built-in search grounding isn't free. Explicit tool calls give sources and testable doubles | One more API key                                                               |
| **tsx at runtime** instead of a compile step             | One source of truth (TS), no build output to keep in sync                                            | Transpiles on startup (negligible); needs a writable `/tmp`                    |
| **Docker Compose** as the primary run path, k8s optional | One command on a clean machine. `kind`/`kubectl` would be extra installs                             | The k8s manifests are a demo, not production-hardened infrastructure           |

### Project layout

```
apps/server   Fastify API, worker and reaper (APP_ROLE), Drizzle schema and migrations, Jest tests
apps/web      React SPA
packages/shared  zod schemas, enums and error codes shared by server and client
k8s/          Kustomize manifests (kind) · Dockerfile · .github/workflows/ci.yml
docs/         production checklist and production notes
```

---

## Further improvements (by priority)

1. **Resumable in-flight runs.** Persist each agent step (tool call and result) in an
   `agent_steps` table. On restart, re-enqueue `running` runs with retries and resume from the last
   completed step. Tool calls would carry idempotency keys, so a replayed `schedule_action` can't
   schedule twice.
2. **Real-time updates.** An SSE endpoint fed by Postgres `LISTEN/NOTIFY`, streaming tokens and
   step events, would replace polling. It works across instances because notifications go through
   the database.
3. **Schedule management.** List and cancel scheduled actions (cancel = conditional update
   `scheduled → cancelled` plus job cancel).
4. **Per-user quotas and cost controls.** Daily token and search budgets, max concurrent runs, max
   pending schedules.
5. **Observability stack.** OpenTelemetry traces (HTTP → job → LLM → search), metrics for queue
   depth, schedule lag (`started_at − run_at`), duration, failures by code and tokens, with alerts
   on lag and failure rate.
6. **End-to-end tests.** Playwright covering join → search → schedule → restart → result.
7. **Long conversations.** Summarise older messages instead of dropping them.
8. **Account features.** Email verification, password reset, session management, account deletion.
9. **Data lifecycle.** Retention policy, export and delete for privacy requests, tested backups.

## Shortcuts taken

- **Polling, not streaming.** The answer appears when complete.
- **In-flight runs aren't resumed after a restart.** They're marked failed / interrupted, and the
  user retries.
- **History truncation.** The agent sees the last 20 messages of a conversation.
- **No email verification or password reset** (by design, per the brief).
- **Rate limits are per instance** (in-memory store). With N API replicas the effective limit is
  N×. A shared store (Postgres or Redis) would fix it.
- **Minimal styling.** Tailwind only, no design system. Desktop-first layout.
- **Kubernetes is a local demo:** in-cluster Postgres, no ingress/TLS, images built locally for
  kind.
- **Schedule limits:** one-time only, 30 s to 7 days ahead, no list or cancel UI (the brief doesn't
  require one).
