import { afterEach, describe, expect, it } from '@jest/globals';
import { eq, sql } from 'drizzle-orm';
import { agentRuns } from '../src/db/schema/index.ts';
import { parseDetail } from './helpers/api.ts';
import { fakeSearch, say, scriptedModel, waitFor } from './helpers/fakes.ts';
import {
  countResults,
  createQueuedRun,
  createScheduledRun,
  readRun,
  sleep,
} from './helpers/runs.ts';
import { createTestApp, type TestApp } from './helpers/test-app.ts';

/**
 * "Restart" = the first instance goes away completely (pools and pg-boss closed, nothing kept in
 * memory) and a new instance starts on the same database.
 */
describe('recovery after a restart', () => {
  const instances: TestApp[] = [];
  const startInstance = async (options: Parameters<typeof createTestApp>[0]) => {
    const instance = await createTestApp(options);
    instances.push(instance);
    return instance;
  };
  afterEach(async () => {
    await Promise.all(instances.splice(0).map((instance) => instance.close()));
  });

  const workerProviders = () => {
    const scripted = scriptedModel([say('NVIDIA is trending up.')]);
    return { scripted, providers: { model: scripted.model, search: fakeSearch([]) } };
  };

  it('runs a schedule that came due while the app was down, exactly once', async () => {
    const before = await startInstance({}); // API only: nobody is processing jobs
    const { childId } = await createScheduledRun(before, new Date(Date.now() + 1000));
    const { databaseUrl } = before;
    await before.close();

    await sleep(1500); // the schedule comes due while no process is running

    const { scripted, providers } = workerProviders();
    const after = await startInstance({ databaseUrl, providers });
    await waitFor(async () =>
      (await readRun(after.database.db, childId)).status === 'succeeded' ? true : undefined,
    );

    await sleep(1500);
    expect(await countResults(after.database.db, childId)).toBe(1);
    expect(scripted.agentCalls()).toHaveLength(1);
  });

  it('re-dispatches a due run whose job was lost, exactly once', async () => {
    const before = await startInstance({});
    const { childId } = await createScheduledRun(before, new Date(Date.now() + 500));
    // Simulate losing the delivery mechanism entirely: the run row is the source of truth.
    await before.database.db.execute(sql`DELETE FROM pgboss.job WHERE name = 'agent-run'`);
    const { databaseUrl } = before;
    await before.close();
    await sleep(1000);

    const { providers } = workerProviders();
    const after = await startInstance({ databaseUrl, providers, reaper: { overdueGraceMs: 0 } });
    await waitFor(async () =>
      (await readRun(after.database.db, childId)).status === 'succeeded' ? true : undefined,
    );
    expect(await countResults(after.database.db, childId)).toBe(1);
  });

  it('marks a run interrupted by a restart as failed instead of running forever', async () => {
    const before = await startInstance({});
    const { user, conversationId, runId } = await createQueuedRun(before);
    // The process died mid-run: the run was claimed, then nothing ever finished it.
    await before.database.db
      .update(agentRuns)
      .set({ status: 'running', startedAt: new Date(Date.now() - 60 * 60 * 1000) })
      .where(eq(agentRuns.id, runId));
    const { databaseUrl } = before;
    await before.close();

    const { providers } = workerProviders();
    const after = await startInstance({ databaseUrl, providers });
    const detail = await waitFor(async () => {
      const response = await after.app.inject({
        method: 'GET',
        url: `/api/conversations/${conversationId}`,
        headers: { cookie: user.cookie },
      });
      const parsed = parseDetail(response);
      return parsed.runs[0]?.status === 'failed' ? parsed : undefined;
    });

    expect(detail.runs[0]).toMatchObject({
      status: 'failed',
      errorCode: 'INTERRUPTED',
      errorMessage: 'This run was interrupted by a server restart. Please try again.',
    });
  });
});
