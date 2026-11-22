import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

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

const optionalSecret = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_ROLE: z.enum(['api', 'worker', 'all']).default('all'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.url().default('postgres://agent:agent@localhost:54329/agent'),
    WEB_DIST_DIR: z.string().default(path.join(REPO_ROOT, 'apps/web/dist')),
    APP_URL: z.url().default('http://localhost:3000'),
    TRUSTED_ORIGINS: originList.default(['http://localhost:5173']),
    BETTER_AUTH_SECRET: z.string().min(32).default(DEV_AUTH_SECRET),
    GOOGLE_GENERATIVE_AI_API_KEY: optionalSecret,
    TAVILY_API_KEY: optionalSecret,
    GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
    AGENT_MAX_STEPS: z.coerce.number().int().min(1).max(20).default(5),
    AGENT_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(600_000).default(60_000),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    TRUST_PROXY: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    RATE_LIMIT_AUTH_PER_MINUTE: z.coerce.number().int().min(1).default(10),
    RATE_LIMIT_WRITES_PER_MINUTE: z.coerce.number().int().min(1).default(20),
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

export function loadEnv(): Env {
  loadDotenv({
    path: [path.join(REPO_ROOT, '.env.local'), path.join(REPO_ROOT, '.env')],
    quiet: true,
  });
  return parseEnv(process.env);
}
