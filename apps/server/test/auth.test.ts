import { errorResponseSchema, meResponseSchema } from '@app/shared';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { LightMyRequestResponse } from 'fastify';
import { join, joinAndGetCookie, login, logout, sessionCookie } from './helpers/auth.ts';
import { createTestApp } from './helpers/test-app.ts';

const PASSWORD = 'correct-horse-battery';

function expectError(response: LightMyRequestResponse, status: number, code: string) {
  expect(response.statusCode).toBe(status);
  expect(errorResponseSchema.parse(response.json()).error.code).toBe(code);
}

describe('authentication', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  const me = (cookie?: string) =>
    ctx.app.inject({ method: 'GET', url: '/api/me', headers: cookie ? { cookie } : {} });

  it('joins, logs out, and logs back in with the same credentials', async () => {
    const credentials = { email: 'ada@example.com', password: PASSWORD };

    const joined = await join(ctx.app, credentials);
    expect(joined.statusCode).toBe(200);
    const joinCookie = sessionCookie(joined);
    const meBody = (await me(joinCookie)).json<{ user: Record<string, unknown> }>();
    expect(meResponseSchema.parse(meBody).user.email).toBe('ada@example.com');
    // The response schema exposes only these fields, whatever else the session user carries.
    expect(Object.keys(meBody.user).sort()).toEqual(['email', 'id']);

    expect((await logout(ctx.app, joinCookie)).statusCode).toBe(200);
    // The old session is revoked server-side, not just cleared in the browser.
    expectError(await me(joinCookie), 401, 'UNAUTHENTICATED');

    const loggedIn = await login(ctx.app, credentials);
    expect(loggedIn.statusCode).toBe(200);
    expect((await me(sessionCookie(loggedIn))).statusCode).toBe(200);
  });

  it('stores a password hash, never the password', async () => {
    await joinAndGetCookie(ctx.app, { email: 'hash@example.com', password: PASSWORD });

    const { rows } = await ctx.database.pool.query<{ password: string }>(
      `SELECT a.password FROM account a JOIN "user" u ON u.id = a.user_id WHERE u.email = $1`,
      ['hash@example.com'],
    );
    expect(rows[0]?.password).toBeTruthy();
    expect(rows[0]?.password).not.toContain(PASSWORD);
  });

  it('rejects invalid credentials with the same generic error for wrong password and unknown email', async () => {
    await joinAndGetCookie(ctx.app, { email: 'grace@example.com', password: PASSWORD });

    const wrongPassword = await login(ctx.app, {
      email: 'grace@example.com',
      password: 'nope-nope-nope',
    });
    const unknownEmail = await login(ctx.app, { email: 'nobody@example.com', password: PASSWORD });

    expectError(wrongPassword, 401, 'INVALID_CREDENTIALS');
    expectError(unknownEmail, 401, 'INVALID_CREDENTIALS');
    expect(wrongPassword.json()).toMatchObject({
      error: { message: 'Invalid email or password.' },
    });
    expect(wrongPassword.cookies).toHaveLength(0);
  });

  it('rejects joining twice with the same email', async () => {
    await joinAndGetCookie(ctx.app, { email: 'linus@example.com', password: PASSWORD });

    expectError(
      await join(ctx.app, { email: 'linus@example.com', password: PASSWORD }),
      422,
      'EMAIL_ALREADY_REGISTERED',
    );
  });

  it('rejects a password that is too short', async () => {
    expectError(
      await join(ctx.app, { email: 'short@example.com', password: 'short' }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('returns 401 for protected routes without a session', async () => {
    expectError(await me(), 401, 'UNAUTHENTICATED');
    expectError(await me('better-auth.session_token=forged'), 401, 'UNAUTHENTICATED');
  });

  it('rejects auth requests from an untrusted origin (CSRF)', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: 'https://evil.example' },
      payload: { email: 'ada@example.com', password: PASSWORD },
    });

    expectError(response, 403, 'FORBIDDEN');
  });
});
