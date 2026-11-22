import { randomUUID } from 'node:crypto';
import pg from 'pg';

export const TEMPLATE_DB = 'app_template';
export const TEST_ADMIN_URL_ENV = 'TEST_PG_ADMIN_URL';

export function withDatabaseName(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/** Creates a fresh, already-migrated database for one test file and returns its URL. */
export async function createTestDatabase(): Promise<string> {
  const adminUrl = process.env[TEST_ADMIN_URL_ENV];
  if (!adminUrl)
    throw new Error(`${TEST_ADMIN_URL_ENV} is not set; is the Jest globalSetup configured?`);

  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    // DDL can't be parameterized; both names are generated here, never external input.
    await client.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`);
  } finally {
    await client.end();
  }
  return withDatabaseName(adminUrl, name);
}
