// Run once before starting any instances (`pnpm db:migrate`), so concurrent
// instances never race on schema changes.
import { loadEnv } from '../config/env.ts';
import { createDatabase } from './client.ts';
import { runMigrations } from './migrate.ts';

const { pool, db } = createDatabase(loadEnv().DATABASE_URL);
try {
  await runMigrations(db);
  console.log('Database migrations applied.');
} finally {
  await pool.end();
}
