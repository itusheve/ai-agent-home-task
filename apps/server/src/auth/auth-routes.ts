import type { ErrorCode } from '@app/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { RateLimitOptions } from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError, unauthorized } from '../http/errors.ts';
import type { Auth } from './auth.ts';

type MappedError = [status: number, code: ErrorCode, message: string];

const emailTaken: MappedError = [
  422,
  'EMAIL_ALREADY_REGISTERED',
  'An account with this email already exists.',
];
const forbiddenOrigin: MappedError = [403, 'FORBIDDEN', 'Request origin is not allowed.'];

// Better Auth error codes -> our stable API errors. Messages stay generic (no account enumeration on login).
const BETTER_AUTH_ERRORS: Partial<Record<string, MappedError>> = {
  INVALID_EMAIL_OR_PASSWORD: [401, 'INVALID_CREDENTIALS', 'Invalid email or password.'],
  USER_ALREADY_EXISTS: emailTaken,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: emailTaken,
  INVALID_EMAIL: [400, 'VALIDATION_ERROR', 'Enter a valid email address.'],
  PASSWORD_TOO_SHORT: [400, 'VALIDATION_ERROR', 'Password is too short.'],
  PASSWORD_TOO_LONG: [400, 'VALIDATION_ERROR', 'Password is too long.'],
  INVALID_ORIGIN: forbiddenOrigin,
  MISSING_OR_NULL_ORIGIN: forbiddenOrigin,
};

const betterAuthErrorBody = z.object({ code: z.string().optional() }).loose();

async function toAppError(response: Response): Promise<AppError> {
  const parsed = betterAuthErrorBody.safeParse(await response.json().catch(() => ({})));
  const mapped =
    parsed.success && parsed.data.code ? BETTER_AUTH_ERRORS[parsed.data.code] : undefined;
  if (mapped) return new AppError(...mapped);
  if (response.status === 401) return unauthorized();
  if (response.status === 429) return new AppError(429, 'RATE_LIMITED', 'Too many requests.');
  if (response.status < 500) return new AppError(response.status, 'BAD_REQUEST', 'Bad request.');
  throw new Error(`Better Auth responded with ${response.status}`);
}

function toFetchRequest(request: FastifyRequest, appUrl: string): Request {
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && request.body != null;
  return new Request(new URL(request.url, appUrl), {
    method: request.method,
    headers: fromNodeHeaders(request.headers),
    ...(hasBody ? { body: JSON.stringify(request.body) } : {}),
  });
}

const SKIPPED_RESPONSE_HEADERS = new Set(['set-cookie', 'content-length', 'transfer-encoding']);

/** Mounts Better Auth's Fetch-API handler on Fastify and normalises its errors to our error shape. */
export function registerAuthRoutes(
  app: FastifyInstance,
  auth: Auth,
  appUrl: string,
  rateLimit: RateLimitOptions,
) {
  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    config: { rateLimit },
    async handler(request, reply) {
      const response = await auth.handler(toFetchRequest(request, appUrl));
      if (response.status >= 400) throw await toAppError(response);

      response.headers.forEach((value, key) => {
        if (!SKIPPED_RESPONSE_HEADERS.has(key)) void reply.header(key, value);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) void reply.header('set-cookie', cookies);

      return reply.status(response.status).send(await response.text());
    },
  });
}
