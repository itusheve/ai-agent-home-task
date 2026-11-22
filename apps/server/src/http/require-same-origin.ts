import type { FastifyInstance, FastifyRequest } from 'fastify';
import { forbidden } from './errors.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestOrigin(request: FastifyRequest): string | undefined {
  const { origin, referer } = request.headers;
  if (origin && origin !== 'null') return origin;
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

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
