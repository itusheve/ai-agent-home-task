import { errorResponseSchema } from '@app/shared';
import { describe, expect, it } from '@jest/globals';
import { useSuiteApp } from './helpers/hooks.ts';

describe('health and error shape', () => {
  const ctx = useSuiteApp();

  it('reports liveness and readiness when the database is reachable', async () => {
    const live = await ctx.app.inject({ method: 'GET', url: '/healthz' });
    const ready = await ctx.app.inject({ method: 'GET', url: '/readyz' });

    expect(live.statusCode).toBe(200);
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toEqual({ status: 'ok' });
  });

  it('returns unknown API routes as a JSON 404 in the shared error shape', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/does-not-exist' });

    expect(res.statusCode).toBe(404);
    const body = errorResponseSchema.parse(res.json());
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.requestId).toBeTruthy();
  });

  it('reports not-ready (503) without leaking internals when the database is unreachable', async () => {
    await ctx.database.pool.end();

    const res = await ctx.app.inject({ method: 'GET', url: '/readyz' });

    expect(res.statusCode).toBe(503);
    const body = errorResponseSchema.parse(res.json());
    expect(body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Database is not reachable',
    });
  });
});
