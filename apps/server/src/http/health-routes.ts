import type { FastifyInstance } from 'fastify';
import { type Db, pingDatabase } from '../db/client.ts';
import { serviceUnavailable } from './errors.ts';

export interface Readiness {
  /** True once shutdown has begun: report not-ready so traffic drains away first. */
  draining: boolean;
}

export function registerHealthRoutes(app: FastifyInstance, db: Db, readiness: Readiness) {
  // Liveness: the process is up. No dependency checks, so a DB blip never restarts pods.
  app.get('/healthz', () => ({ status: 'ok' }));

  // Readiness: this instance can serve traffic (DB reachable, not shutting down). The job queue
  // is started before the HTTP server listens, so a listening instance always has it.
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
