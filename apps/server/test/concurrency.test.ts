import { afterEach, describe, expect, it } from '@jest/globals';
import { enqueueAgentRun } from '../src/jobs/queue.ts';
import { claimRun } from '../src/modules/runs/repository.ts';
import { fakeSearch, say, scriptedModel, waitFor } from './helpers/fakes.ts';
import {
  countResults,
  createQueuedRun,
  createScheduledRun,
  readRun,
  sleep,
} from './helpers/runs.ts';
import { createTestApp, type TestApp } from './helpers/test-app.ts';

describe('concurrent workers', () => {
  const instances: TestApp[] = [];
  const startInstance = async (options: Parameters<typeof createTestApp>[0]) => {
    const instance = await createTestApp(options);
    instances.push(instance);
    return instance;
  };
  afterEach(async () => {
    await Promise.all(instances.splice(0).map((instance) => instance.close()));
  });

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
    // Duplicate deliveries of the same run (e.g. a re-dispatch racing the original job).
    for (let i = 0; i < 5; i += 1) await enqueueAgentRun(api.queue, runId);

    const a = worker(api.databaseUrl);
    const b = worker(api.databaseUrl);
    await Promise.all([a.start(), b.start()]);

    await waitFor(async () =>
      (await readRun(api.database.db, runId)).status === 'succeeded' ? true : undefined,
    );
    await sleep(1500); // let every duplicate job be fetched and skipped
    expect(await countResults(api.database.db, runId)).toBe(1);
    expect(a.scripted.agentCalls().length + b.scripted.agentCalls().length).toBe(1);
  });

  it('produces one result when a due schedule is picked up by competing instances', async () => {
    const api = await startInstance({});
    const { childId } = await createScheduledRun(api, new Date(Date.now() + 1000));
    await enqueueAgentRun(api.queue, childId); // a second, immediate delivery competing with the delayed one

    const a = worker(api.databaseUrl);
    const b = worker(api.databaseUrl);
    await Promise.all([a.start(), b.start()]);

    await waitFor(async () =>
      (await readRun(api.database.db, childId)).status === 'succeeded' ? true : undefined,
    );
    await sleep(2000); // the delayed job comes due too, and must be a no-op
    expect(await countResults(api.database.db, childId)).toBe(1);
    expect(a.scripted.agentCalls().length + b.scripted.agentCalls().length).toBe(1);
  });
});
