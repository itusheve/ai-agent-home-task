import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { pino } from 'pino';
import { createDatabase } from '../src/db/client.ts';
import { runMigrations } from '../src/db/migrate.ts';
import { startQueue } from '../src/jobs/queue.ts';
import { TEST_AGENT_TIMEOUT_MS } from './helpers/test-app.ts';
import { TEMPLATE_DB, TEST_ADMIN_URL_ENV, withDatabaseName } from './helpers/test-database.ts';

export default async function globalSetup() {
  const container = await new PostgreSqlContainer('postgres:17-alpine').start();
  const adminUrl = container.getConnectionUri();
  const templateUrl = withDatabaseName(adminUrl, TEMPLATE_DB);

  const admin = createDatabase(adminUrl);
  await admin.pool.query(`CREATE DATABASE ${TEMPLATE_DB}`);
  await admin.pool.end();

  const template = createDatabase(templateUrl);
  await runMigrations(template.db);
  await template.pool.end();

  const queue = await startQueue({
    connectionString: templateUrl,
    agentTimeoutMs: TEST_AGENT_TIMEOUT_MS,
    log: pino({ level: 'silent' }),
  });
  await queue.stop({ graceful: false, close: true });

  process.env[TEST_ADMIN_URL_ENV] = adminUrl;
  globalThis.__PG_CONTAINER__ = container;
}
