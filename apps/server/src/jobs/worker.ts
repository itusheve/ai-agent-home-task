import type { Logger } from 'pino';
import type { AgentLimits } from '../agent/run-agent.ts';
import type { SchedulingPolicy } from '../agent/tools/schedule-action.ts';
import type { Database } from '../db/client.ts';
import { createScheduler } from '../modules/runs/scheduler.ts';
import type { Providers } from '../providers/index.ts';
import { createAgentRunHandler } from './agent-run.worker.ts';
import { AGENT_RUN_QUEUE, type AgentRunJob, type Queue } from './queue.ts';
import { type ReaperOptions, startReaper } from './reaper.ts';

interface WorkerOptions {
  queue: Queue;
  database: Database;
  providers: Providers;
  limits: AgentLimits;
  schedulingPolicy: SchedulingPolicy;
  reaper: ReaperOptions;
  /** How often idle workers check for due jobs. Only wakes the poller; never the source of truth. */
  pollingIntervalSeconds: number;
  log: Logger;
}

/** Starts consuming agent runs plus the reaper. Safe to run in any number of processes at once. */
export async function startWorker({
  queue,
  database,
  pollingIntervalSeconds,
  reaper,
  log,
  ...agent
}: WorkerOptions) {
  await queue.work<AgentRunJob>(
    AGENT_RUN_QUEUE,
    { pollingIntervalSeconds },
    createAgentRunHandler({
      ...agent,
      database,
      scheduler: createScheduler(database, queue),
      log,
    }),
  );
  await startReaper({ queue, database, log, ...reaper });
}
