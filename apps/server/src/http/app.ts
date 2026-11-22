import { randomUUID } from 'node:crypto';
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
import { type Readiness, registerHealthRoutes } from './health-routes.ts';
import { registerRateLimits } from './rate-limits.ts';
import { registerSameOriginCheck } from './require-same-origin.ts';
import { registerSecurityHeaders } from './security-headers.ts';
import { registerSpa } from './spa.ts';

export interface AppDeps {
  env: Env;
  database: Database;
  queue: Queue;
  /** Shared with the worker; typed as Fastify's base logger so route types stay default. */
  log: FastifyBaseLogger;
  /** Flipped by graceful shutdown so load balancers stop routing here before the server closes. */
  readiness?: Readiness;
}

export async function buildApp({
  env,
  database,
  queue,
  log,
  readiness = { draining: false },
}: AppDeps) {
  const app = Fastify({
    loggerInstance: log,
    bodyLimit: 64 * 1024,
    requestTimeout: 30_000,
    // Our own ids (not client-supplied): logged on every line and returned as x-request-id.
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    trustProxy: env.TRUST_PROXY,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('user', null);
  app.addHook('onSend', async (request, reply) => {
    void reply.header('x-request-id', request.id);
  });
  registerErrorHandling(app);
  await registerSecurityHeaders(app);
  registerSameOriginCheck(app, [env.APP_URL, ...env.TRUSTED_ORIGINS]);
  const rateLimits = await registerRateLimits(app, env);

  const auth = createAuth(env, database.db, app.log);
  const requireUser = createRequireUser(auth);

  registerHealthRoutes(app, database.db, readiness);
  registerAuthRoutes(app, auth, env.APP_URL, rateLimits.auth);
  registerMeRoutes(app, requireUser);
  registerConversationRoutes(app, {
    service: createConversationsService(database, queue),
    requireUser,
    writeRateLimit: rateLimits.writes,
  });
  await registerSpa(app, env.WEB_DIST_DIR);

  return app;
}
