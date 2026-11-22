import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import type { Db } from './client.ts';
import * as schema from './schema/index.ts';

/** Raw SQL on the transaction's connection, in the shape pg-boss accepts as `options.db`. */
export interface SqlExecutor {
  executeSql(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

export interface Tx {
  /** Drizzle bound to the transaction, so repositories work unchanged. */
  db: Db;
  /** Lets other libraries (pg-boss `send`) write in the same transaction. */
  sql: SqlExecutor;
}

interface TxOptions {
  /** Read-only, consistent snapshot: every query sees the database as of the first one. */
  snapshot?: boolean;
}

/** Runs `fn` in one transaction on a dedicated pooled connection; commits or rolls back. */
export async function withTx<T>(
  pool: pg.Pool,
  fn: (tx: Tx) => Promise<T>,
  { snapshot = false }: TxOptions = {},
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(snapshot ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
    const result = await fn({
      db: drizzle({ client, schema }),
      sql: { executeSql: (text, values) => client.query(text, values) },
    });
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
