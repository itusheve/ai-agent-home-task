import rateLimit, { type RateLimitOptions } from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.ts';
import { tooManyRequests } from './errors.ts';

export interface RateLimits {
  /** Join/login/logout: per client IP, against credential stuffing. */
  auth: RateLimitOptions;
  /** Work-creating writes (start conversation, send message): per user, against cost abuse. */
  writes: RateLimitOptions;
}

/**
 * Registered once, applied per route via `config.rateLimit`. Exceeding a limit returns 429 in the
 * standard error shape with Retry-After. The store is per-instance memory (README shortcuts).
 */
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
      // After requireUser has resolved the session, so the limit follows the user, not the IP.
      hook: 'preHandler',
      keyGenerator: (request) => request.user?.id ?? request.ip,
    },
  };
}
