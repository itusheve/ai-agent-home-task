import type { Logger } from 'pino';
import { runFailure } from '../agent/errors.ts';
import type { Database } from '../db/client.ts';
import { interruptStaleRuns, listOverdueRunIds } from '../modules/runs/repository.ts';
import { enqueueAgentRun, type Queue, REAPER_QUEUE } from './queue.ts';

export interface ReaperOptions {
  /** A `running` run older than this lost its worker. Must exceed the agent's hard timeout. */
  leaseMs: number;
  /** A due run still unclaimed after this long has lost its job. */
  overdueGraceMs: number;
}

interface ReaperDeps extends ReaperOptions {
  queue: Queue;
  database: Database;
  log: Logger;
}

/**
 * Keeps run state honest when processes die. Two sweeps, both idempotent:
 * 1. stale `running` runs (worker crashed or restarted mid-run) → failed / INTERRUPTED;
 * 2. overdue `queued`/`scheduled` runs (job lost) → job re-sent. Duplicate jobs are harmless:
 *    the claim is a compare-and-set and results are unique per run.
 */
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

/** Runs the reaper every minute via pg-boss cron: one execution per tick across all instances. */
export async function startReaper(deps: ReaperDeps) {
  const reap = createReaper(deps);
  await deps.queue.schedule(REAPER_QUEUE, '* * * * *');
  await deps.queue.work(REAPER_QUEUE, reap);
  // Also once at startup, so a restart recovers immediately instead of within a minute.
  await reap();
}
