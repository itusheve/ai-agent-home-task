import { describe, expect, it } from '@jest/globals';
import { enqueueAgentRun } from '../src/jobs/queue.ts';
import { claimRun } from '../src/modules/runs/repository.ts';
import { fakeSearch, say, scriptedModel, sleep } from './helpers/fakes.ts';
import {
  countResults,
  createQueuedRun,
  createScheduledRun,
  waitForRunStatus,
} from './helpers/runs.ts';
import { useAppsPerTest } from './helpers/hooks.ts';
import type { TestApp } from './helpers/test-app.ts';

describe('concurrent workers', () => {
  const startInstance = useAppsPerTest();

  const worker = (databaseUrl: string) => {
    const scripted = scriptedModel([say('Only one of us answers.')]);
    return {
      scripted,
      start: () =>
        startInstance({
          databaseUrl,
          providers: { model: scripted.model, search: fakeSearch([]) },
        }),
    };
  };

  const startTwoWorkers = async (databaseUrl: string) => {
    const workers = [worker(databaseUrl), worker(databaseUrl)];
    await Promise.all(workers.map((w) => w.start()));
    return () => workers.reduce((total, w) => total + w.scripted.agentCalls().length, 0);
  };

  const expectExactlyOneResult = async (
    api: TestApp,
    runId: string,
    agentCalls: () => number,
    settleMs: number,
  ) => {
    await waitForRunStatus(api.database.db, runId, 'succeeded');
    await sleep(settleMs);
    expect(await countResults(api.database.db, runId)).toBe(1);
    expect(agentCalls()).toBe(1);
  };

  it('lets exactly one of many simultaneous claims win', async () => {
    const app = await startInstance({});
    const { runId } = await createQueuedRun(app);

    const claims = await Promise.all(
      Array.from({ length: 10 }, () => claimRun(app.database.db, runId)),
    );

    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it('produces one result when two worker instances receive duplicate jobs for a run', async () => {
    const api = await startInstance({});
    const { runId } = await createQueuedRun(api);
    for (let i = 0; i < 5; i += 1) await enqueueAgentRun(api.queue, runId);

    const agentCalls = await startTwoWorkers(api.databaseUrl);

    await expectExactlyOneResult(api, runId, agentCalls, 1500);
  });

  it('produces one result when a due schedule is picked up by competing instances', async () => {
    const api = await startInstance({});
    const { childId } = await createScheduledRun(api, new Date(Date.now() + 1000));
    await enqueueAgentRun(api.queue, childId);

    const agentCalls = await startTwoWorkers(api.databaseUrl);

    await expectExactlyOneResult(api, childId, agentCalls, 2000);
  });
});
