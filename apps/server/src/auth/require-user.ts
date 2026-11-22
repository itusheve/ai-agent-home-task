import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { unauthorized } from '../http/errors.ts';
import type { Auth, AuthUser } from './auth.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireUser; registered once with `decorateRequest('user', null)`. */
    user: AuthUser | null;
  }
}

/** preHandler that resolves the session cookie to a user, or rejects with 401. */
export function createRequireUser(auth: Auth): preHandlerAsyncHookHandler {
  return async (request) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw unauthorized();
    request.user = session.user;
  };
}

/** The authenticated user in routes guarded by requireUser. The one place the null check lives. */
export function getUser(request: FastifyRequest): AuthUser {
  if (!request.user) throw unauthorized();
  return request.user;
}
