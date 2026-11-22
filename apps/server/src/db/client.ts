import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.ts';

export type Db = NodePgDatabase<typeof schema>;

export interface Database {
  pool: pg.Pool;
  db: Db;
}

const STATEMENT_TIMEOUT_MS = 15_000;

export function createDatabase(databaseUrl: string, { maxConnections = 10 } = {}): Database {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: maxConnections,
    statement_timeout: STATEMENT_TIMEOUT_MS,
    connectionTimeoutMillis: 5_000,
  });
  return { pool, db: drizzle({ client: pool, schema }) };
}

export async function pingDatabase(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}
