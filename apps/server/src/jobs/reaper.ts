import type { Logger } from 'pino';
import { runFailure } from '../agent/errors.ts';
import type { Database } from '../db/client.ts';
import { interruptStaleRuns, listOverdueRunIds } from '../modules/runs/repository.ts';
import { enqueueAgentRun, type Queue, REAPER_QUEUE } from './queue.ts';

export interface ReaperOptions {
  leaseMs: number;
  overdueGraceMs: number;
}

interface ReaperDeps extends ReaperOptions {
  queue: Queue;
  database: Database;
  log: Logger;
}

function createReaper({ queue, database, leaseMs, overdueGraceMs, log }: ReaperDeps) {
  return async function reap() {
    const interrupted = await interruptStaleRuns(database.db, leaseMs, runFailure('INTERRUPTED'));
    const overdue = await listOverdueRunIds(database.db, overdueGraceMs);
    for (const runId of overdue) await enqueueAgentRun(queue, runId);
    if (interrupted.length > 0 || overdue.length > 0) {
      log.warn({ interrupted, redispatched: overdue }, 'Reaper recovered runs');
    }
  };
}

export async function startReaper(deps: ReaperDeps) {
  const reap = createReaper(deps);
  await deps.queue.schedule(REAPER_QUEUE, '* * * * *');
  await deps.queue.work(REAPER_QUEUE, reap);
  await reap();
}
