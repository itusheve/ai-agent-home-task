import type { FastifyInstance } from 'fastify';
import { type Db, pingDatabase } from '../db/client.ts';
import { serviceUnavailable } from './errors.ts';

export interface Readiness {
  draining: boolean;
}

export function registerHealthRoutes(app: FastifyInstance, db: Db, readiness: Readiness) {
  app.get('/healthz', () => ({ status: 'ok' }));

  app.get('/readyz', async (request) => {
    if (readiness.draining) throw serviceUnavailable('Shutting down');
    try {
      await pingDatabase(db);
    } catch (err) {
      request.log.warn({ err }, 'Readiness check failed');
      throw serviceUnavailable('Database is not reachable');
    }
    return { status: 'ok' };
  });
}
