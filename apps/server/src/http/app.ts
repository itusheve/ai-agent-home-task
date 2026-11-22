import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { createAuth } from '../auth/auth.ts';
import { registerAuthRoutes } from '../auth/auth-routes.ts';
import { registerMeRoutes } from '../auth/me-routes.ts';
import { createRequireUser } from '../auth/require-user.ts';
import type { Env } from '../config/env.ts';
import type { Db } from '../db/client.ts';
import { registerErrorHandling } from './error-handler.ts';
import { registerHealthRoutes } from './health-routes.ts';
import { registerSameOriginCheck } from './require-same-origin.ts';
import { registerSpa } from './spa.ts';

export interface AppDeps {
  env: Env;
  db: Db;
}

export async function buildApp({ env, db }: AppDeps) {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    },
    bodyLimit: 64 * 1024,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('authUser', null);
  registerErrorHandling(app);
  registerSameOriginCheck(app, [env.APP_URL, ...env.TRUSTED_ORIGINS]);

  const auth = createAuth(env, db, app.log);
  const requireUser = createRequireUser(auth);

  registerHealthRoutes(app, db);
  registerAuthRoutes(app, auth, env.APP_URL);
  registerMeRoutes(app, requireUser);
  await registerSpa(app, env.WEB_DIST_DIR);

  return app;
}
