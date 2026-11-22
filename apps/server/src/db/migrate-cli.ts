import { loadEnv } from '../config/env.ts';
import { createLogger } from '../logger.ts';
import { createDatabase } from './client.ts';
import { runMigrations } from './migrate.ts';

const env = loadEnv();
const log = createLogger(env.LOG_LEVEL);
const { pool, db } = createDatabase(env.DATABASE_URL);
try {
  await runMigrations(db);
  log.info('Database migrations applied');
} finally {
  await pool.end();
}
