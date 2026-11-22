import { parseEnv } from '../../src/config/env.ts';
import { createDatabase } from '../../src/db/client.ts';
import { buildApp } from '../../src/http/app.ts';
import { createTestDatabase } from './test-database.ts';

export const TEST_APP_URL = 'http://localhost:3000';

/** An app instance on its own migrated database. Call `close()` in afterAll. */
export async function createTestApp() {
  const databaseUrl = await createTestDatabase();
  const env = parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: databaseUrl,
    WEB_DIST_DIR: '/nonexistent',
    APP_URL: TEST_APP_URL,
  });
  const database = createDatabase(databaseUrl);
  const app = await buildApp({ env, db: database.db });

  return {
    app,
    database,
    async close() {
      await app.close();
      await database.pool.end().catch(() => undefined);
    },
  };
}
