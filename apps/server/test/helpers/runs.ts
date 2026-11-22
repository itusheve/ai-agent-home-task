import { and, eq } from 'drizzle-orm';
import type { Db } from '../../src/db/client.ts';
import { agentRuns, messages } from '../../src/db/schema/index.ts';
import { createScheduler } from '../../src/modules/runs/scheduler.ts';
import { createUser, parseSubmitted } from './api.ts';
import type { TestApp } from './test-app.ts';

// Test-side reads go straight to the shared database: every instance sees the same state.

export async function readRun(db: Db, runId: string) {
  const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
  if (!run) throw new Error(`run ${runId} not found`);
  return run;
}

export async function countResults(db: Db, runId: string): Promise<number> {
  const rows = await db
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.agentRunId, runId), eq(messages.role, 'assistant')));
  return rows.length;
}

/** A conversation with a queued run (and its job) created through the real API. */
export async function createQueuedRun(app: TestApp) {
  const user = await createUser(app.app);
  const { conversation, run } = parseSubmitted(await user.startConversation('Hello'));
  return { user, conversationId: conversation.id, runId: run.id };
}

/**
 * A scheduled run due at `runAt`, created through the real scheduler (run row + delayed job in
 * one transaction). Its parent run is marked finished so only the scheduled run is pending.
 */
export async function createScheduledRun(app: TestApp, runAt: Date) {
  const { user, conversationId, runId } = await createQueuedRun(app);
  await app.database.db
    .update(agentRuns)
    .set({ status: 'succeeded' })
    .where(eq(agentRuns.id, runId));
  const child = await createScheduler(
    app.database,
    app.queue,
  )({
    parent: await readRun(app.database.db, runId),
    task: 'Search for NVIDIA news and report the trend',
    runAt,
  });
  return { user, conversationId, childId: child.id };
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
