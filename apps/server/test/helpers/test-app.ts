import { pino } from 'pino';
import type { AgentLimits } from '../../src/agent/run-agent.ts';
import {
  DEFAULT_SCHEDULING_POLICY,
  type SchedulingPolicy,
} from '../../src/agent/tools/schedule-action.ts';
import { parseEnv } from '../../src/config/env.ts';
import { createDatabase } from '../../src/db/client.ts';
import { buildApp } from '../../src/http/app.ts';
import { startQueue } from '../../src/jobs/queue.ts';
import type { ReaperOptions } from '../../src/jobs/reaper.ts';
import { startWorker } from '../../src/jobs/worker.ts';
import type { Providers } from '../../src/providers/index.ts';
import { createTestDatabase } from './test-database.ts';

export const TEST_APP_URL = 'http://localhost:3000';
export const TEST_AGENT_TIMEOUT_MS = 10_000;

interface TestAppOptions {
  /** Override env (e.g. low rate limits). Rate limits default high so tests aren't throttled. */
  env?: Record<string, string>;
  /** Join an existing database: a second instance, or a "restarted" one. Default: a fresh DB. */
  databaseUrl?: string;
  /** When given, a real queue worker (and reaper) runs with these (fake) providers. */
  providers?: Providers;
  limits?: Partial<AgentLimits>;
  scheduling?: Partial<SchedulingPolicy>;
  reaper?: Partial<ReaperOptions>;
}

/**
 * The same composition as main.ts: API + queue, and optionally a worker. External providers are
 * always test doubles. Each call is an independent "instance" (own pools, own pg-boss client).
 */
export async function createTestApp(options: TestAppOptions = {}) {
  const databaseUrl = options.databaseUrl ?? (await createTestDatabase());
  const env = parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: databaseUrl,
    WEB_DIST_DIR: '/nonexistent',
    APP_URL: TEST_APP_URL,
    RATE_LIMIT_AUTH_PER_MINUTE: '10000',
    RATE_LIMIT_WRITES_PER_MINUTE: '10000',
    ...options.env,
  });
  const log = pino({ level: 'silent' });
  const database = createDatabase(databaseUrl);
  const queue = await startQueue({
    connectionString: databaseUrl,
    agentTimeoutMs: TEST_AGENT_TIMEOUT_MS,
    log,
  });
  if (options.providers) {
    await startWorker({
      queue,
      database,
      providers: options.providers,
      limits: { maxSteps: 5, timeoutMs: TEST_AGENT_TIMEOUT_MS, ...options.limits },
      schedulingPolicy: { ...DEFAULT_SCHEDULING_POLICY, ...options.scheduling },
      reaper: { leaseMs: TEST_AGENT_TIMEOUT_MS + 5_000, overdueGraceMs: 60_000, ...options.reaper },
      pollingIntervalSeconds: 0.5,
      log,
    });
  }
  const readiness = { draining: false };
  const app = await buildApp({ env, database, queue, log, readiness });

  return {
    app,
    database,
    databaseUrl,
    queue,
    readiness,
    /** Simulates the process going away: no graceful drain, connections closed. */
    async close() {
      await app.close();
      await queue.stop({ graceful: false, close: true });
      await database.pool.end().catch(() => undefined);
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
