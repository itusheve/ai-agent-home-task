import type { ModelMessage } from 'ai';
import type { Job } from 'pg-boss';
import type { Logger } from 'pino';
import { classifyAgentError } from '../agent/errors.ts';
import { buildSystemPrompt, scheduledTaskMessage } from '../agent/prompts.ts';
import { type AgentLimits, runAgent } from '../agent/run-agent.ts';
import { SourceCollector } from '../agent/sources.ts';
import { fallbackTitle, generateTitle } from '../agent/title.ts';
import { buildTools } from '../agent/tools/index.ts';
import type { SchedulingPolicy } from '../agent/tools/schedule-action.ts';
import type { Database } from '../db/client.ts';
import { withTx } from '../db/with-tx.ts';
import {
  findConversation,
  setTitleIfMissing,
  touchConversation,
} from '../modules/conversations/repository.ts';
import {
  insertAssistantMessage,
  listRecentMessages,
  type MessageRow,
} from '../modules/messages/repository.ts';
import {
  claimRun,
  markRunFailed,
  markRunSucceeded,
  type RunRow,
} from '../modules/runs/repository.ts';
import type { Scheduler } from '../modules/runs/scheduler.ts';
import type { Providers } from '../providers/index.ts';
import type { AgentRunJob } from './queue.ts';

/** Messages of context sent to the model; older ones are dropped (see README shortcuts). */
const HISTORY_LIMIT = 20;

export interface AgentRunWorkerDeps {
  database: Database;
  providers: Providers;
  scheduler: Scheduler;
  limits: AgentLimits;
  schedulingPolicy: SchedulingPolicy;
  log: Logger;
}

const toModelMessages = (history: MessageRow[]): ModelMessage[] =>
  history.map((message) => ({ role: message.role, content: message.content }));

export function createAgentRunHandler({
  database,
  providers,
  scheduler,
  limits,
  schedulingPolicy,
  log,
}: AgentRunWorkerDeps) {
  const { db, pool } = database;

  /** Stores the answer and finishes the run atomically. False if the run was reaped meanwhile. */
  const complete = (run: RunRow, text: string, sources: SourceCollector) =>
    withTx(pool, async ({ db: tx }) => {
      if (!(await markRunSucceeded(tx, run.id))) return false;
      // The unique index on (agent_run_id) for assistant messages rejects a second result.
      await insertAssistantMessage(tx, {
        userId: run.userId,
        conversationId: run.conversationId,
        agentRunId: run.id,
        content: text,
        sources: sources.all(),
      });
      await touchConversation(tx, run.userId, run.conversationId);
      return true;
    });

  /** Titles a new conversation from its first message. Non-fatal: falls back, never throws. */
  async function ensureTitle(run: RunRow, history: MessageRow[], runLog: Logger) {
    try {
      const conversation = await findConversation(db, run.userId, run.conversationId);
      const firstUserMessage = history.find((message) => message.role === 'user');
      if (!conversation || conversation.title || !firstUserMessage) return;
      const title = await generateTitle(providers.model, firstUserMessage.content).catch(
        (err: unknown) => {
          runLog.warn({ err }, 'Title generation failed; using the first message');
          return fallbackTitle(firstUserMessage.content);
        },
      );
      await setTitleIfMissing(db, run.userId, run.conversationId, title);
    } catch (err) {
      runLog.warn({ err }, 'Could not save conversation title');
    }
  }

  async function execute(run: RunRow, runLog: Logger, startedAtMs: number) {
    const history = await listRecentMessages(db, run.userId, run.conversationId, HISTORY_LIMIT);
    const isScheduled = run.trigger === 'schedule';
    const messages = toModelMessages(history);
    // A scheduled run acts on the task the user asked for earlier, with the conversation as context.
    if (isScheduled && run.prompt) {
      messages.push({
        role: 'user',
        content: scheduledTaskMessage(run.prompt, run.createdAt, run.timezone),
      });
    }

    // Titling needs only the first message, so it runs alongside the agent and is usually ready
    // by the time the answer lands (when the sidebar refreshes).
    const titled = isScheduled ? undefined : ensureTitle(run, history, runLog);

    const sources = new SourceCollector();
    const result = await runAgent({
      model: providers.model,
      instructions: buildSystemPrompt({
        now: new Date(),
        timezone: run.timezone,
        canSchedule: !isScheduled,
      }),
      messages,
      tools: buildTools({
        search: providers.search,
        sources,
        timezone: run.timezone,
        log: runLog,
        // Scheduled runs get no scheduling tool: no recursive or runaway schedules.
        ...(isScheduled
          ? {}
          : {
              scheduling: {
                policy: schedulingPolicy,
                schedule: async (task, runAt) => {
                  const child = await scheduler({ parent: run, task, runAt });
                  runLog.info({ scheduledRunId: child.id, runAt: child.runAt }, 'Run scheduled');
                  return child;
                },
              },
            }),
      }),
      limits,
      onToolCall: (tool) => {
        runLog.info({ tool }, 'Tool called');
      },
    });

    if (!(await complete(run, result.text, sources))) {
      runLog.warn('Run was no longer running when it finished; result discarded');
      return;
    }
    runLog.info(
      { steps: result.steps, usage: result.usage, durationMs: Date.now() - startedAtMs },
      'Run succeeded',
    );
    await titled;
  }

  async function processRun(job: Job<AgentRunJob>) {
    const { runId } = job.data;
    const startedAtMs = Date.now();
    const run = await claimRun(db, runId);
    if (!run) {
      // Already claimed by another worker, finished, or not yet due: nothing to do.
      log.debug({ runId, jobId: job.id }, 'Run not claimable; skipping');
      return;
    }
    const runLog = log.child({ runId, jobId: job.id, conversationId: run.conversationId });
    runLog.info({ trigger: run.trigger }, 'Run claimed');
    try {
      await execute(run, runLog, startedAtMs);
    } catch (err) {
      const failure = classifyAgentError(err);
      runLog.warn({ err, code: failure.code, durationMs: Date.now() - startedAtMs }, 'Run failed');
      await markRunFailed(db, run.id, failure);
    }
  }

  return async (jobs: Job<AgentRunJob>[]) => {
    for (const job of jobs) await processRun(job);
  };
}
