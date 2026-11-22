// Composition root. APP_ROLE picks what this process runs: the HTTP API, the job worker, or both.
// Every role is stateless: all state lives in Postgres, so any number of each can run at once.
import { DEFAULT_SCHEDULING_POLICY } from './agent/tools/schedule-action.ts';
import { loadEnv } from './config/env.ts';
import { createDatabase } from './db/client.ts';
import { buildApp } from './http/app.ts';
import { buildHealthApp } from './http/health-app.ts';
import { startQueue } from './jobs/queue.ts';
import { startWorker } from './jobs/worker.ts';
import { createLogger } from './logger.ts';
import { createProviders } from './providers/index.ts';

const WORKER_POLLING_INTERVAL_SECONDS = 2;
// A run can't legitimately be `running` longer than the agent timeout; add slack for completion.
const LEASE_SLACK_MS = 30_000;
// A due run normally starts within one polling interval; after a minute its job is presumed lost.
const OVERDUE_GRACE_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;
// After readiness flips to failing, keep serving briefly so load balancers stop routing here.
const DRAIN_DELAY_MS = 2_000;

const env = loadEnv();
const log = createLogger(env.LOG_LEVEL);
const runsApi = env.APP_ROLE === 'api' || env.APP_ROLE === 'all';
const runsWorker = env.APP_ROLE === 'worker' || env.APP_ROLE === 'all';

// Effective non-secret config, for debuggability. Keys and secrets are never logged.
log.info(
  {
    nodeEnv: env.NODE_ENV,
    role: env.APP_ROLE,
    port: env.PORT,
    appUrl: env.APP_URL,
    model: runsWorker ? env.GEMINI_MODEL : undefined,
    maxSteps: env.AGENT_MAX_STEPS,
    agentTimeoutMs: env.AGENT_TIMEOUT_MS,
    dbPoolMax: env.DB_POOL_MAX,
  },
  'Starting',
);

// Fail fast, with a readable message, on missing provider keys before opening any connections.
function providersOrExit() {
  try {
    return createProviders(env);
  } catch (err) {
    log.fatal(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
const providers = runsWorker ? providersOrExit() : undefined;
const database = createDatabase(env.DATABASE_URL, { maxConnections: env.DB_POOL_MAX });
const queue = await startQueue({
  connectionString: env.DATABASE_URL,
  agentTimeoutMs: env.AGENT_TIMEOUT_MS,
  log,
});

if (providers) {
  await startWorker({
    queue,
    database,
    providers,
    limits: { maxSteps: env.AGENT_MAX_STEPS, timeoutMs: env.AGENT_TIMEOUT_MS },
    schedulingPolicy: DEFAULT_SCHEDULING_POLICY,
    reaper: { leaseMs: env.AGENT_TIMEOUT_MS + LEASE_SLACK_MS, overdueGraceMs: OVERDUE_GRACE_MS },
    log,
    pollingIntervalSeconds: WORKER_POLLING_INTERVAL_SECONDS,
  });
  log.info('Worker started');
}

const readiness = { draining: false };
// API roles serve the app (which includes health routes); a worker serves health routes only,
// so it can be probed like any other pod.
const app = runsApi
  ? await buildApp({ env, database, queue, log, readiness })
  : buildHealthApp(database.db, log, readiness);
await app.listen({ port: env.PORT, host: '0.0.0.0' });

// Graceful shutdown, bounded in time: fail readiness, drain briefly, stop taking requests, let
// in-flight jobs finish (up to SHUTDOWN_TIMEOUT_MS), then close the DB pool. A run cut off here
// stays "running" until the reaper marks it interrupted.
let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, 'Shutting down');
  readiness.draining = true;
  if (runsApi) await new Promise((resolve) => setTimeout(resolve, DRAIN_DELAY_MS));
  await app.close();
  await queue.stop({ graceful: true, timeout: SHUTDOWN_TIMEOUT_MS });
  await database.pool.end();
  process.exit(0);
}
process.on('SIGINT', (signal) => void shutdown(signal));
process.on('SIGTERM', (signal) => void shutdown(signal));
