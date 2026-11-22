import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { Env } from '../config/env.ts';
import type { Db } from '../db/client.ts';
import { registerErrorHandling } from './error-handler.ts';
import { registerHealthRoutes } from './health-routes.ts';
import { registerSpa } from './spa.ts';

export interface AppDeps {
  env: Pick<Env, 'LOG_LEVEL' | 'WEB_DIST_DIR'>;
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
  registerErrorHandling(app);

  registerHealthRoutes(app, db);
  await registerSpa(app, env.WEB_DIST_DIR);

  return app;
}
