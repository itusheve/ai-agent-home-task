import { createDatabase } from '../../src/db/client.ts';
import { buildApp } from '../../src/http/app.ts';
import { createTestDatabase } from './test-database.ts';

/** An app instance on its own migrated database. Call `close()` in afterAll. */
export async function createTestApp() {
  const database = createDatabase(await createTestDatabase());
  const app = await buildApp({
    env: { LOG_LEVEL: 'silent', WEB_DIST_DIR: '/nonexistent' },
    db: database.db,
  });

  return {
    app,
    database,
    async close() {
      await app.close();
      await database.pool.end().catch(() => undefined);
    },
  };
}
