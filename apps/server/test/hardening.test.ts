import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { errorResponseSchema } from '@app/shared';
import { afterEach, describe, expect, it } from '@jest/globals';
import { createUser, expectError } from './helpers/api.ts';
import { login } from './helpers/auth.ts';
import { createTestApp, type TestApp } from './helpers/test-app.ts';

describe('production hardening', () => {
  let ctx: TestApp | undefined;
  afterEach(async () => {
    await ctx?.close();
    ctx = undefined;
  });

  it('sends security headers with a strict Content-Security-Policy', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/healthz' });

    const csp = String(res.headers['content-security-policy']);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("img-src 'self' data:");
    expect(csp).not.toContain('unsafe-inline');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('returns a request id header that matches the id in error responses', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/nope' });

    const requestId = res.headers['x-request-id'];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(errorResponseSchema.parse(res.json()).error.requestId).toBe(requestId);
  });

  it('rate-limits auth attempts per client with 429 and Retry-After', async () => {
    ctx = await createTestApp({ env: { RATE_LIMIT_AUTH_PER_MINUTE: '3' } });
    const credentials = { email: 'nobody@example.com', password: 'wrong-password' };

    for (let i = 0; i < 3; i += 1) {
      expect((await login(ctx.app, credentials)).statusCode).toBe(401);
    }
    const limited = await login(ctx.app, credentials);

    expectError(limited, 429, 'RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('rate-limits work-creating writes per user, not globally', async () => {
    ctx = await createTestApp({ env: { RATE_LIMIT_WRITES_PER_MINUTE: '2' } });
    const alice = await createUser(ctx.app);
    const bob = await createUser(ctx.app);

    expect((await alice.startConversation('one')).statusCode).toBe(202);
    expect((await alice.startConversation('two')).statusCode).toBe(202);
    expectError(await alice.startConversation('three'), 429, 'RATE_LIMITED');
    expect((await bob.startConversation('bob is unaffected')).statusCode).toBe(202);
  });

  it('reports not-ready while draining for shutdown', async () => {
    ctx = await createTestApp();
    ctx.readiness.draining = true;

    expectError(
      await ctx.app.inject({ method: 'GET', url: '/readyz' }),
      503,
      'SERVICE_UNAVAILABLE',
    );
    expect((await ctx.app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);
  });

  it('serves the SPA with long-lived caching for hashed assets and no-cache for index.html', async () => {
    const dist = mkdtempSync(path.join(tmpdir(), 'web-dist-'));
    mkdirSync(path.join(dist, 'assets'));
    writeFileSync(path.join(dist, 'index.html'), '<!doctype html><div id="root"></div>');
    writeFileSync(path.join(dist, 'assets', 'index-abc123.js'), 'console.log(1)');
    ctx = await createTestApp({ env: { WEB_DIST_DIR: dist } });

    const asset = await ctx.app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    const deepLink = await ctx.app.inject({ method: 'GET', url: '/c/some-conversation' });
    const unknownApi = await ctx.app.inject({ method: 'GET', url: '/api/unknown' });

    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(deepLink.statusCode).toBe(200);
    expect(deepLink.body).toContain('<div id="root">');
    expect(deepLink.headers['cache-control']).toBe('no-cache');
    expectError(unknownApi, 404, 'NOT_FOUND');
  });
});
