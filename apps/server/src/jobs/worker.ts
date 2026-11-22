import { type AgentRunWorkerDeps, createAgentRunHandler } from './agent-run.worker.ts';
import { AGENT_RUN_QUEUE, type AgentRunJob, type Queue } from './queue.ts';

interface WorkerOptions extends AgentRunWorkerDeps {
  queue: Queue;
  /** How often idle workers check for due jobs. Only wakes the poller; never the source of truth. */
  pollingIntervalSeconds: number;
}

/** Starts consuming agent runs. Safe to run in any number of processes at once. */
export async function startWorker({ queue, pollingIntervalSeconds, ...deps }: WorkerOptions) {
  await queue.work<AgentRunJob>(
    AGENT_RUN_QUEUE,
    { pollingIntervalSeconds },
    createAgentRunHandler(deps),
  );
}
