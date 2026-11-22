import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.ts';
import { serviceUnavailable } from './errors.ts';

export function registerHealthRoutes(app: FastifyInstance, db: Db) {
  // Liveness: the process is up.
  app.get('/healthz', () => ({ status: 'ok' }));

  // Readiness: this instance can reach the database.
  app.get('/readyz', async (request) => {
    try {
      await db.execute(sql`select 1`);
    } catch (err) {
      request.log.warn({ err }, 'Readiness check failed');
      throw serviceUnavailable('Database is not reachable');
    }
    return { status: 'ok' };
  });
}
