import type { Credentials } from '@app/shared';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { TEST_APP_URL } from './test-app.ts';

// Browsers always send Origin on POST; Better Auth (and our CSRF check) require it.
const ORIGIN_HEADERS = { origin: TEST_APP_URL };

export function join(app: FastifyInstance, credentials: Credentials) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    headers: ORIGIN_HEADERS,
    payload: { ...credentials, name: credentials.email },
  });
}

export function login(app: FastifyInstance, credentials: Credentials) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    headers: ORIGIN_HEADERS,
    payload: credentials,
  });
}

export function logout(app: FastifyInstance, cookie: string) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/sign-out',
    headers: { ...ORIGIN_HEADERS, cookie },
  });
}

/** `Cookie` request header built from a response's Set-Cookie headers. */
export function sessionCookie(response: LightMyRequestResponse): string {
  return response.cookies.map(({ name, value }) => `${name}=${value}`).join('; ');
}

/** Joins a new user and returns a cookie header for authenticated requests. */
export async function joinAndGetCookie(app: FastifyInstance, credentials: Credentials) {
  const response = await join(app, credentials);
  if (response.statusCode !== 200) throw new Error(`join failed: ${response.body}`);
  return sessionCookie(response);
}
