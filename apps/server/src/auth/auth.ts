import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@app/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { FastifyBaseLogger } from 'fastify';
import type { Env } from '../config/env.ts';
import type { Db } from '../db/client.ts';
import * as authSchema from '../db/schema/auth.ts';

export type AuthEnv = Pick<Env, 'NODE_ENV' | 'APP_URL' | 'TRUSTED_ORIGINS' | 'BETTER_AUTH_SECRET'>;

export function createAuth(env: AuthEnv, db: Db, log: FastifyBaseLogger) {
  return betterAuth({
    baseURL: env.APP_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.TRUSTED_ORIGINS,
    database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      // Joining signs the user in straight away.
      autoSignIn: true,
    },
    // One rate limiter for the whole API (@fastify/rate-limit); Better Auth's default store is
    // per-process memory, which would behave inconsistently across instances.
    rateLimit: { enabled: false },
    // 7-day sessions, refreshed (sliding) at most once a day while the user is active.
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    advanced: { useSecureCookies: env.NODE_ENV === 'production' },
    telemetry: { enabled: false },
    // Route Better Auth's logs through pino so they share levels, format and redaction.
    logger: {
      log: (level, message) => {
        log[level](`[auth] ${message}`);
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Inferred from the Better Auth config, so it tracks any added user fields automatically. */
export type AuthUser = Auth['$Infer']['Session']['user'];
