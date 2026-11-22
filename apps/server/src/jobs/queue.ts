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
  agentTimeoutMs: number;
  log: Logger;
}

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
  const queues = {
    [AGENT_RUN_QUEUE]: {
      retryLimit: 0,
      expireInSeconds: Math.ceil(agentTimeoutMs / 1000) + 30,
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
  tx?: SqlExecutor;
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
