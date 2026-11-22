import { and, eq } from 'drizzle-orm';
import type { Db } from '../../src/db/client.ts';
import { agentRuns, messages } from '../../src/db/schema/index.ts';
import { createScheduler } from '../../src/modules/runs/scheduler.ts';
import type { RunStatus } from '@app/shared';
import { createUser, parseSubmitted } from './api.ts';
import { waitFor } from './fakes.ts';
import type { TestApp } from './test-app.ts';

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

export async function createQueuedRun(app: TestApp) {
  const user = await createUser(app.app);
  const { conversation, run } = parseSubmitted(await user.startConversation('Hello'));
  return { user, conversationId: conversation.id, runId: run.id };
}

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

export function waitForRunStatus(db: Db, runId: string, status: RunStatus) {
  return waitFor(async () => ((await readRun(db, runId)).status === status ? true : undefined));
}
