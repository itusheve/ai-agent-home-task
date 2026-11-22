import { pino } from 'pino';
import type { AgentLimits } from '../../src/agent/run-agent.ts';
import { parseEnv } from '../../src/config/env.ts';
import { createDatabase } from '../../src/db/client.ts';
import { buildApp } from '../../src/http/app.ts';
import { startQueue } from '../../src/jobs/queue.ts';
import { startWorker } from '../../src/jobs/worker.ts';
import type { Providers } from '../../src/providers/index.ts';
import { createTestDatabase } from './test-database.ts';

export const TEST_APP_URL = 'http://localhost:3000';
export const TEST_AGENT_TIMEOUT_MS = 10_000;

interface TestAppOptions {
  /** When given, a real queue worker runs with these (fake) providers. */
  providers?: Providers;
  limits?: Partial<AgentLimits>;
}

/**
 * The same composition as main.ts, on a fresh migrated database: API + queue, and optionally a
 * worker. External providers are always test doubles. Call `close()` in afterAll.
 */
export async function createTestApp({ providers, limits }: TestAppOptions = {}) {
  const databaseUrl = await createTestDatabase();
  const env = parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: databaseUrl,
    WEB_DIST_DIR: '/nonexistent',
    APP_URL: TEST_APP_URL,
  });
  const log = pino({ level: 'silent' });
  const database = createDatabase(databaseUrl);
  const queue = await startQueue({
    connectionString: databaseUrl,
    agentTimeoutMs: TEST_AGENT_TIMEOUT_MS,
    log,
  });
  if (providers) {
    await startWorker({
      queue,
      database,
      providers,
      limits: { maxSteps: 5, timeoutMs: TEST_AGENT_TIMEOUT_MS, ...limits },
      log,
      pollingIntervalSeconds: 0.5,
    });
  }
  const app = await buildApp({ env, database, queue, log });

  return {
    app,
    database,
    async close() {
      await app.close();
      await queue.stop({ graceful: false, close: true });
      await database.pool.end().catch(() => undefined);
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
