import Fastify, { type FastifyBaseLogger } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { createAuth } from '../auth/auth.ts';
import { registerAuthRoutes } from '../auth/auth-routes.ts';
import { registerMeRoutes } from '../auth/me-routes.ts';
import { createRequireUser } from '../auth/require-user.ts';
import type { Env } from '../config/env.ts';
import type { Database } from '../db/client.ts';
import type { Queue } from '../jobs/queue.ts';
import { registerConversationRoutes } from '../modules/conversations/routes.ts';
import { createConversationsService } from '../modules/conversations/service.ts';
import { registerErrorHandling } from './error-handler.ts';
import { registerHealthRoutes } from './health-routes.ts';
import { registerSameOriginCheck } from './require-same-origin.ts';
import { registerSpa } from './spa.ts';

export interface AppDeps {
  env: Env;
  database: Database;
  queue: Queue;
  /** Shared with the worker; typed as Fastify's base logger so route types stay default. */
  log: FastifyBaseLogger;
}

export async function buildApp({ env, database, queue, log }: AppDeps) {
  const app = Fastify({
    loggerInstance: log,
    bodyLimit: 64 * 1024,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('user', null);
  registerErrorHandling(app);
  registerSameOriginCheck(app, [env.APP_URL, ...env.TRUSTED_ORIGINS]);

  const auth = createAuth(env, database.db, app.log);
  const requireUser = createRequireUser(auth);

  registerHealthRoutes(app, database.db);
  registerAuthRoutes(app, auth, env.APP_URL);
  registerMeRoutes(app, requireUser);
  registerConversationRoutes(app, createConversationsService(database, queue), requireUser);
  await registerSpa(app, env.WEB_DIST_DIR);

  return app;
}
