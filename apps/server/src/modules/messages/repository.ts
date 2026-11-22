import type { Source } from '@app/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import { messages } from '../../db/schema/index.ts';

export type MessageRow = typeof messages.$inferSelect;

export const MESSAGE_IDEMPOTENCY_INDEX = 'messages_idempotency_idx';

export function listMessages(
  db: Db,
  userId: string,
  conversationId: string,
): Promise<MessageRow[]> {
  return db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.userId, userId)))
    .orderBy(asc(messages.createdAt));
}

export async function findMessageByClientRequestId(
  db: Db,
  userId: string,
  clientRequestId: string,
): Promise<MessageRow | undefined> {
  const [row] = await db
    .select()
    .from(messages)
    .where(and(eq(messages.userId, userId), eq(messages.clientRequestId, clientRequestId)));
  return row;
}

export async function insertUserMessage(
  db: Db,
  values: {
    userId: string;
    conversationId: string;
    agentRunId: string;
    content: string;
    clientRequestId: string | null;
  },
): Promise<MessageRow> {
  const [row] = await db
    .insert(messages)
    .values({ ...values, role: 'user' })
    .returning();
  if (!row) throw new Error('Message insert returned no row');
  return row;
}

/** Recent history for the agent's context window, oldest first. */
export async function listRecentMessages(
  db: Db,
  userId: string,
  conversationId: string,
  limit: number,
): Promise<MessageRow[]> {
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.userId, userId)))
    .orderBy(desc(messages.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function insertAssistantMessage(
  db: Db,
  values: {
    userId: string;
    conversationId: string;
    agentRunId: string;
    content: string;
    sources: Source[];
  },
): Promise<void> {
  await db.insert(messages).values({
    ...values,
    role: 'assistant',
    sources: values.sources.length > 0 ? values.sources : null,
  });
}
