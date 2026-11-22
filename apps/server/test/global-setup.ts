// One Postgres container per test run. Migrations are applied once to a template database;
// each test file then clones it (CREATE DATABASE ... TEMPLATE), which is fast and fully isolated.
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { createDatabase } from '../src/db/client.ts';
import { runMigrations } from '../src/db/migrate.ts';
import { TEMPLATE_DB, TEST_ADMIN_URL_ENV, withDatabaseName } from './helpers/test-database.ts';

export default async function globalSetup() {
  const container = await new PostgreSqlContainer('postgres:17-alpine').start();
  const adminUrl = container.getConnectionUri();

  const admin = createDatabase(adminUrl);
  await admin.pool.query(`CREATE DATABASE ${TEMPLATE_DB}`);
  await admin.pool.end();

  const template = createDatabase(withDatabaseName(adminUrl, TEMPLATE_DB));
  await runMigrations(template.db);
  await template.pool.end();

  // Inherited by Jest workers; read by createTestDatabase().
  process.env[TEST_ADMIN_URL_ENV] = adminUrl;
  globalThis.__PG_CONTAINER__ = container;
}
