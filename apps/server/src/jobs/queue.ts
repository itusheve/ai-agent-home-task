import { PgBoss } from 'pg-boss';
import type { Logger } from 'pino';
import type { SqlExecutor } from '../db/with-tx.ts';

export const AGENT_RUN_QUEUE = 'agent-run';
export const REAPER_QUEUE = 'reap-runs';

const DAY_SECONDS = 24 * 60 * 60;

export interface AgentRunJob {
  runId: string;
}

export type Queue = PgBoss;

export interface QueueOptions {
  connectionString: string;
  /** Upper bound for one agent run; the job expires shortly after. */
  agentTimeoutMs: number;
  log: Logger;
}

/**
 * pg-boss is only the delivery mechanism: `agent_runs` is the source of truth for run state.
 * Jobs carry just a runId; workers claim the run atomically in `agent_runs` before doing work.
 * All queues are defined here (createQueue is idempotent, so every instance may call it).
 */
export async function startQueue({
  connectionString,
  agentTimeoutMs,
  log,
}: QueueOptions): Promise<Queue> {
  const boss = new PgBoss({ connectionString, schema: 'pgboss', application_name: 'agent-queue' });
  boss.on('error', (err) => {
    log.error({ err }, 'Job queue error');
  });
  await boss.start();
  // createQueue keeps existing settings, so apply them with updateQueue too: config changes take
  // effect on the next deploy.
  const queues = {
    [AGENT_RUN_QUEUE]: {
      // Failures are recorded on the run and shown to the user; never retried automatically.
      retryLimit: 0,
      expireInSeconds: Math.ceil(agentTimeoutMs / 1000) + 30,
      // Finished jobs are only delivery records (run state lives in agent_runs): prune them.
      deleteAfterSeconds: 3 * DAY_SECONDS,
    },
    [REAPER_QUEUE]: { retryLimit: 0, expireInSeconds: 60, deleteAfterSeconds: DAY_SECONDS },
  };
  for (const [name, options] of Object.entries(queues)) {
    await boss.createQueue(name, options);
    await boss.updateQueue(name, options);
  }
  return boss;
}

interface EnqueueOptions {
  /** Write the job in the caller's transaction, so the run row and its job commit together. */
  tx?: SqlExecutor;
  /** Deliver no earlier than this (scheduled runs). The run row's run_at stays authoritative. */
  startAfter?: Date;
}

export async function enqueueAgentRun(
  queue: Queue,
  runId: string,
  { tx, startAfter }: EnqueueOptions = {},
) {
  const job: AgentRunJob = { runId };
  await queue.send(AGENT_RUN_QUEUE, job, {
    ...(tx ? { db: tx } : {}),
    ...(startAfter ? { startAfter } : {}),
  });
}
