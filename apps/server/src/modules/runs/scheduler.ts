import type { Database } from '../../db/client.ts';
import { withTx } from '../../db/with-tx.ts';
import { enqueueAgentRun, type Queue } from '../../jobs/queue.ts';
import { insertScheduledRun, type RunRow } from './repository.ts';

export interface ScheduleRequest {
  parent: RunRow;
  task: string;
  runAt: Date;
}

/**
 * Durable scheduling: the run row and its delayed job commit in one transaction. Nothing waits
 * in memory, so the schedule survives restarts; if the job were ever lost, the reaper re-sends it.
 */
export function createScheduler({ pool }: Database, queue: Queue) {
  return ({ parent, task, runAt }: ScheduleRequest) =>
    withTx(pool, async (tx) => {
      const run = await insertScheduledRun(tx.db, {
        userId: parent.userId,
        conversationId: parent.conversationId,
        parentRunId: parent.id,
        timezone: parent.timezone,
        prompt: task,
        runAt,
      });
      await enqueueAgentRun(queue, run.id, { tx: tx.sql, startAfter: runAt });
      return run;
    });
}

export type Scheduler = ReturnType<typeof createScheduler>;
