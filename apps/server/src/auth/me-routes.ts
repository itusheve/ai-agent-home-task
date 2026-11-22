import { meResponseSchema } from '@app/shared';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { currentUser } from './require-user.ts';

export function registerMeRoutes(app: FastifyInstance, requireUser: preHandlerAsyncHookHandler) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .get(
      '/api/me',
      { preHandler: requireUser, schema: { response: { 200: meResponseSchema } } },
      (request) => ({ user: currentUser(request) }),
    );
}
