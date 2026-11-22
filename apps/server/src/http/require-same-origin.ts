import type { FastifyInstance, FastifyRequest } from 'fastify';
import { forbidden } from './errors.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestOrigin(request: FastifyRequest): string | undefined {
  const { origin, referer } = request.headers;
  if (origin && origin !== 'null') return origin;
  // Some privacy settings strip Origin but keep Referer.
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * CSRF defence for cookie-authenticated requests: every state-changing /api request must come from
 * a trusted browser origin. Browsers always send Origin on POST, so legitimate calls pass.
 * Covers our routes and Better Auth's (which skips its own check when no session cookie exists).
 */
export function registerSameOriginCheck(app: FastifyInstance, trustedOrigins: string[]) {
  const allowed = new Set(trustedOrigins.map((url) => new URL(url).origin));

  app.addHook('onRequest', (request, _reply, done) => {
    const isMutatingApiCall = !SAFE_METHODS.has(request.method) && request.url.startsWith('/api/');
    const origin = requestOrigin(request);
    if (isMutatingApiCall && (!origin || !allowed.has(origin))) {
      done(forbidden('Request origin is not allowed.'));
      return;
    }
    done();
  });
}
