import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import { agentRuns } from '../../db/schema/index.ts';

export type RunRow = typeof agentRuns.$inferSelect;

export const ONE_ACTIVE_USER_RUN_INDEX = 'agent_runs_one_active_user_run_idx';

export function listRuns(db: Db, userId: string, conversationId: string): Promise<RunRow[]> {
  return db
    .select()
    .from(agentRuns)
    .where(and(eq(agentRuns.conversationId, conversationId), eq(agentRuns.userId, userId)))
    .orderBy(asc(agentRuns.createdAt));
}

export async function findRun(db: Db, userId: string, runId: string): Promise<RunRow | undefined> {
  const [row] = await db
    .select()
    .from(agentRuns)
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.userId, userId)));
  return row;
}

/** A run triggered by a user message, queued to start immediately. */
export async function insertQueuedRun(
  db: Db,
  values: { userId: string; conversationId: string; timezone: string },
): Promise<RunRow> {
  const [row] = await db
    .insert(agentRuns)
    .values({ ...values, trigger: 'user_message', status: 'queued' })
    .returning();
  if (!row) throw new Error('Run insert returned no row');
  return row;
}
