import type { SendMessageBody } from '@app/shared';
import type { Database, Db } from '../../db/client.ts';
import { isUniqueViolation } from '../../db/errors.ts';
import { type Tx, withTx } from '../../db/with-tx.ts';
import { conversationNotFound, idempotencyKeyReused, runInProgress } from '../../http/errors.ts';
import { enqueueAgentRun, type Queue } from '../../jobs/queue.ts';
import {
  findMessageByClientRequestId,
  insertUserMessage,
  listMessages,
  MESSAGE_IDEMPOTENCY_INDEX,
  type MessageRow,
} from '../messages/repository.ts';
import {
  findRun,
  insertQueuedRun,
  listRuns,
  ONE_ACTIVE_USER_RUN_INDEX,
  type RunRow,
} from '../runs/repository.ts';
import {
  type ConversationRow,
  findConversation,
  insertConversation,
  listConversations,
  touchConversation,
} from './repository.ts';

export interface SubmitInput extends SendMessageBody {
  idempotencyKey: string | undefined;
}

export interface Submitted {
  conversation: ConversationRow;
  message: MessageRow;
  run: RunRow;
}

export function createConversationsService({ db, pool }: Database, queue: Queue) {
  /** The result of an earlier request with the same Idempotency-Key, if there was one. */
  async function findPrevious(
    userId: string,
    idempotencyKey: string,
    conversationId: string | undefined,
  ): Promise<Submitted | undefined> {
    const message = await findMessageByClientRequestId(db, userId, idempotencyKey);
    if (!message) return undefined;
    if (conversationId && message.conversationId !== conversationId) throw idempotencyKeyReused();

    const [conversation, run] = await Promise.all([
      findConversation(db, userId, message.conversationId),
      message.agentRunId ? findRun(db, userId, message.agentRunId) : undefined,
    ]);
    if (!conversation || !run) throw new Error('Idempotent replay found incomplete records');
    return { conversation, message, run };
  }

  /**
   * Stores a user message, its queued run and the run's job in one transaction. `resolveConversation` creates
   * or claims the target conversation inside that transaction. Retries with the same key return
   * the original result; a second active run in the conversation is rejected by a unique index.
   */
  async function submit(
    userId: string,
    input: SubmitInput,
    resolveConversation: (tx: Db) => Promise<ConversationRow>,
    existingConversationId?: string,
  ): Promise<Submitted> {
    const { idempotencyKey } = input;
    if (idempotencyKey) {
      const previous = await findPrevious(userId, idempotencyKey, existingConversationId);
      if (previous) return previous;
    }

    try {
      return await withTx(pool, async (tx: Tx) => {
        const conversation = await resolveConversation(tx.db);
        const run = await insertQueuedRun(tx.db, {
          userId,
          conversationId: conversation.id,
          timezone: input.timezone,
        });
        const message = await insertUserMessage(tx.db, {
          userId,
          conversationId: conversation.id,
          agentRunId: run.id,
          content: input.content,
          clientRequestId: idempotencyKey ?? null,
        });
        // Same transaction: a run can never exist without its job, or a job without its run.
        await enqueueAgentRun(queue, run.id, { tx: tx.sql });
        return { conversation, message, run };
      });
    } catch (error) {
      const activeRunExists = isUniqueViolation(error, ONE_ACTIVE_USER_RUN_INDEX);
      // A concurrent duplicate of this request may have won the race. Its run blocks ours
      // (active-run index) before our message reaches the idempotency index, so check both.
      // Postgres reports the violation only after the winner commits, so its rows are visible.
      if (
        idempotencyKey &&
        (activeRunExists || isUniqueViolation(error, MESSAGE_IDEMPOTENCY_INDEX))
      ) {
        const previous = await findPrevious(userId, idempotencyKey, existingConversationId);
        if (previous) return previous;
      }
      if (activeRunExists) throw runInProgress();
      throw error;
    }
  }

  return {
    list: (userId: string) => listConversations(db, userId),

    /**
     * One snapshot, so a run that completes mid-read can't appear "succeeded" without its answer
     * (or the answer without the run).
     */
    get: (userId: string, conversationId: string) =>
      withTx(
        pool,
        async ({ db: tx }) => {
          const conversation = await findConversation(tx, userId, conversationId);
          if (!conversation) throw conversationNotFound();
          const messages = await listMessages(tx, userId, conversationId);
          const runs = await listRuns(tx, userId, conversationId);
          return { conversation, messages, runs };
        },
        { snapshot: true },
      ),

    start: (userId: string, input: SubmitInput) =>
      submit(userId, input, (tx) => insertConversation(tx, userId)),

    sendMessage: (userId: string, conversationId: string, input: SubmitInput) =>
      submit(
        userId,
        input,
        async (tx) => {
          const conversation = await touchConversation(tx, userId, conversationId);
          if (!conversation) throw conversationNotFound();
          return conversation;
        },
        conversationId,
      ),
  };
}

export type ConversationsService = ReturnType<typeof createConversationsService>;
