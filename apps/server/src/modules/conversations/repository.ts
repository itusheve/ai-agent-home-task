import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import { conversations } from '../../db/schema/index.ts';

export type ConversationRow = typeof conversations.$inferSelect;

export function listConversations(db: Db, userId: string): Promise<ConversationRow[]> {
  return db
    .select()
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt));
}

export async function findConversation(
  db: Db,
  userId: string,
  conversationId: string,
): Promise<ConversationRow | undefined> {
  const [row] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));
  return row;
}

export async function insertConversation(db: Db, userId: string): Promise<ConversationRow> {
  const [row] = await db.insert(conversations).values({ userId }).returning();
  if (!row) throw new Error('Conversation insert returned no row');
  return row;
}

/** Moves the conversation to the top of the sidebar. Undefined if it isn't this user's. */
export async function touchConversation(
  db: Db,
  userId: string,
  conversationId: string,
): Promise<ConversationRow | undefined> {
  const [row] = await db
    .update(conversations)
    .set({ updatedAt: sql`now()` })
    .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
    .returning();
  return row;
}

/** Sets the AI title once; a no-op if a title already exists. */
export async function setTitleIfMissing(
  db: Db,
  userId: string,
  conversationId: string,
  title: string,
): Promise<void> {
  await db
    .update(conversations)
    .set({ title })
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.userId, userId),
        isNull(conversations.title),
      ),
    );
}
