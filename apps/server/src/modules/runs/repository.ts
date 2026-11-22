import { and, asc, eq, inArray, lte } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import { agentRuns } from '../../db/schema/index.ts';
import { dbNow, olderThan } from '../../db/sql.ts';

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

// --- Worker-side state transitions -------------------------------------------------------
// Called by the job worker for a runId from the queue. Each transition is a conditional
// UPDATE (compare-and-set), so concurrent or duplicate deliveries cannot both win.

/** Atomically claims a due run. Undefined if another worker claimed it or it already ended. */
export async function claimRun(db: Db, runId: string): Promise<RunRow | undefined> {
  const [row] = await db
    .update(agentRuns)
    .set({ status: 'running', startedAt: dbNow() })
    .where(
      and(
        eq(agentRuns.id, runId),
        inArray(agentRuns.status, ['queued', 'scheduled']),
        lte(agentRuns.runAt, dbNow()),
      ),
    )
    .returning();
  return row;
}

/** Marks a running run as succeeded. False if it is no longer running (e.g. it was reaped). */
export async function markRunSucceeded(db: Db, runId: string): Promise<boolean> {
  const rows = await db
    .update(agentRuns)
    .set({ status: 'succeeded', finishedAt: dbNow() })
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, 'running')))
    .returning({ id: agentRuns.id });
  return rows.length > 0;
}

export async function markRunFailed(
  db: Db,
  runId: string,
  failure: { code: string; message: string },
): Promise<void> {
  await db
    .update(agentRuns)
    .set({
      status: 'failed',
      finishedAt: dbNow(),
      errorCode: failure.code,
      errorMessage: failure.message,
    })
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, 'running')));
}

/** A one-time run created by the schedule_action tool, due at `runAt`. */
export async function insertScheduledRun(
  db: Db,
  values: {
    userId: string;
    conversationId: string;
    parentRunId: string;
    timezone: string;
    prompt: string;
    runAt: Date;
  },
): Promise<RunRow> {
  const [row] = await db
    .insert(agentRuns)
    .values({ ...values, trigger: 'schedule', status: 'scheduled' })
    .returning();
  if (!row) throw new Error('Run insert returned no row');
  return row;
}

// --- Reaper ------------------------------------------------------------------------------

/** Fails runs stuck in `running` past their lease (their worker died). Returns their ids. */
export async function interruptStaleRuns(
  db: Db,
  leaseMs: number,
  failure: { code: string; message: string },
): Promise<string[]> {
  const rows = await db
    .update(agentRuns)
    .set({
      status: 'failed',
      finishedAt: dbNow(),
      errorCode: failure.code,
      errorMessage: failure.message,
    })
    .where(and(eq(agentRuns.status, 'running'), olderThan(agentRuns.startedAt, leaseMs)))
    .returning({ id: agentRuns.id });
  return rows.map((row) => row.id);
}

/** Runs that were due more than `graceMs` ago but never claimed (e.g. their job was lost). */
export async function listOverdueRunIds(db: Db, graceMs: number, limit = 100): Promise<string[]> {
  const rows = await db
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(
      and(inArray(agentRuns.status, ['queued', 'scheduled']), olderThan(agentRuns.runAt, graceMs)),
    )
    .orderBy(asc(agentRuns.runAt))
    .limit(limit);
  return rows.map((row) => row.id);
}
