import type { ModelMessage } from 'ai';
import type { Job } from 'pg-boss';
import type { Logger } from 'pino';
import { classifyAgentError } from '../agent/errors.ts';
import { buildSystemPrompt } from '../agent/prompts.ts';
import { type AgentLimits, runAgent } from '../agent/run-agent.ts';
import { SourceCollector } from '../agent/sources.ts';
import { generateTitle } from '../agent/title.ts';
import { buildTools } from '../agent/tools/index.ts';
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
import type { Providers } from '../providers/index.ts';
import type { AgentRunJob } from './queue.ts';

const HISTORY_LIMIT = 20;

export interface AgentRunWorkerDeps {
  database: Database;
  providers: Providers;
  limits: AgentLimits;
  log: Logger;
}

const toModelMessages = (history: MessageRow[]): ModelMessage[] =>
  history.map((message) => ({ role: message.role, content: message.content }));

export function createAgentRunHandler({ database, providers, limits, log }: AgentRunWorkerDeps) {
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

  async function ensureTitle(run: RunRow, history: MessageRow[]) {
    const conversation = await findConversation(db, run.userId, run.conversationId);
    const firstUserMessage = history.find((message) => message.role === 'user');
    if (!conversation || conversation.title || !firstUserMessage) return;
    const title = await generateTitle(providers.model, firstUserMessage.content);
    await setTitleIfMissing(db, run.userId, run.conversationId, title);
  }

  async function execute(run: RunRow, runLog: Logger) {
    const history = await listRecentMessages(db, run.userId, run.conversationId, HISTORY_LIMIT);
    const sources = new SourceCollector();
    const { text } = await runAgent({
      model: providers.model,
      instructions: buildSystemPrompt({ now: new Date(), timezone: run.timezone }),
      messages: toModelMessages(history),
      tools: buildTools({ search: providers.search, sources, log: runLog }),
      limits,
    });

    if (!(await complete(run, text, sources))) {
      runLog.warn('Run was no longer running when it finished; result discarded');
      return;
    }
    runLog.info('Run succeeded');
    await ensureTitle(run, history).catch((err: unknown) => {
      runLog.warn({ err }, 'Title generation failed');
    });
  }

  async function processRun(runId: string) {
    const run = await claimRun(db, runId);
    if (!run) {
      // Already claimed by another worker, finished, or not yet due: nothing to do.
      log.debug({ runId }, 'Run not claimable; skipping');
      return;
    }
    const runLog = log.child({ runId, conversationId: run.conversationId });
    try {
      await execute(run, runLog);
    } catch (err) {
      const failure = classifyAgentError(err);
      runLog.warn({ err, code: failure.code }, 'Run failed');
      await markRunFailed(db, run.id, failure);
    }
  }

  return async (jobs: Job<AgentRunJob>[]) => {
    for (const job of jobs) await processRun(job.data.runId);
  };
}
