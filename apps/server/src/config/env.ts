import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_ROLE: z.enum(['api', 'worker', 'all']).default('all'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Default matches docker-compose.yml so a reviewer only has to supply provider keys.
  DATABASE_URL: z.url().default('postgres://agent:agent@localhost:54329/agent'),
  // Built SPA served by the API in `pnpm start`. Absent in dev (Vite serves it) and in tests.
  WEB_DIST_DIR: z.string().default(path.join(REPO_ROOT, 'apps/web/dist')),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(source: Record<string, string | undefined>): Env {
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
