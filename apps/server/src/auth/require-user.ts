import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { unauthorized } from '../http/errors.ts';
import type { Auth, AuthUser } from './auth.ts';

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
  }
}

export function createRequireUser(auth: Auth): preHandlerAsyncHookHandler {
  return async (request) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw unauthorized();
    request.user = session.user;
  };
}

export function getUser(request: FastifyRequest): AuthUser {
  if (!request.user) throw unauthorized();
  return request.user;
}
