import rateLimit, { type RateLimitOptions } from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.ts';
import { tooManyRequests } from './errors.ts';

export interface RateLimits {
  auth: RateLimitOptions;
  writes: RateLimitOptions;
}

export async function registerRateLimits(
  app: FastifyInstance,
  env: Pick<Env, 'RATE_LIMIT_AUTH_PER_MINUTE' | 'RATE_LIMIT_WRITES_PER_MINUTE'>,
): Promise<RateLimits> {
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) => tooManyRequests(context.after),
  });
  return {
    auth: { max: env.RATE_LIMIT_AUTH_PER_MINUTE, timeWindow: '1 minute' },
    writes: {
      max: env.RATE_LIMIT_WRITES_PER_MINUTE,
      timeWindow: '1 minute',
      hook: 'preHandler',
      keyGenerator: (request) => request.user?.id ?? request.ip,
    },
  };
}
