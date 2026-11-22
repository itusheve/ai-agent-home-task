import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { unauthenticated } from '../http/errors.ts';
import type { Auth } from './auth.ts';

export interface AuthUser {
  id: string;
  email: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser: AuthUser | null;
  }
}

/** preHandler that resolves the session cookie to a user or rejects with 401. */
export function createRequireUser(auth: Auth): preHandlerAsyncHookHandler {
  return async (request) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw unauthenticated();
    request.authUser = { id: session.user.id, email: session.user.email };
  };
}

/** The authenticated user; only valid in routes guarded by requireUser. */
export function currentUser(request: FastifyRequest): AuthUser {
  if (!request.authUser) throw unauthenticated();
  return request.authUser;
}
