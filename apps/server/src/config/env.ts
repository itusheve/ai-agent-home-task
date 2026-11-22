import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

// Local-only default so `pnpm start` works with no config. Rejected in production.
const DEV_AUTH_SECRET = 'dev-only-insecure-secret-change-me-0123456789';

const originList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_ROLE: z.enum(['api', 'worker', 'all']).default('all'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    // Default matches docker-compose.yml so a reviewer only has to supply provider keys.
    DATABASE_URL: z.url().default('postgres://agent:agent@localhost:54329/agent'),
    // Built SPA served by the API in `pnpm start`. Absent in dev (Vite serves it) and in tests.
    WEB_DIST_DIR: z.string().default(path.join(REPO_ROOT, 'apps/web/dist')),
    // Public origin of the app; drives auth cookies and origin (CSRF) checks.
    APP_URL: z.url().default('http://localhost:3000'),
    // Extra browser origins allowed to call the API (default: the Vite dev server).
    TRUSTED_ORIGINS: originList.default(['http://localhost:5173']),
    BETTER_AUTH_SECRET: z.string().min(32).default(DEV_AUTH_SECRET),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.BETTER_AUTH_SECRET !== DEV_AUTH_SECRET, {
    path: ['BETTER_AUTH_SECRET'],
    message: 'Set a real BETTER_AUTH_SECRET in production',
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/** Reads `.env.local` then `.env` from the repo root (first value wins; real env vars win over both). */
export function loadEnv(): Env {
  loadDotenv({
    path: [path.join(REPO_ROOT, '.env.local'), path.join(REPO_ROOT, '.env')],
    quiet: true,
  });
  return parseEnv(process.env);
}
