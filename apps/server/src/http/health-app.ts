import Fastify, { type FastifyBaseLogger } from 'fastify';
import type { Db } from '../db/client.ts';
import { registerErrorHandling, sendNotFound } from './error-handler.ts';
import { type Readiness, registerHealthRoutes } from './health-routes.ts';

/**
 * Health endpoints only, for worker processes (which serve no API), so orchestrators can probe
 * them exactly like API pods. Not exposed via any Service.
 */
export function buildHealthApp(db: Db, log: FastifyBaseLogger, readiness: Readiness) {
  const app = Fastify({ loggerInstance: log, disableRequestLogging: true });
  registerErrorHandling(app);
  registerHealthRoutes(app, db, readiness);
  app.setNotFoundHandler(sendNotFound);
  return app;
}
