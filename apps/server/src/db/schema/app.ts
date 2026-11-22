import { MESSAGE_ROLES, RUN_STATUSES, RUN_TRIGGERS } from '@app/shared';
import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.ts';

export const runStatus = pgEnum('run_status', RUN_STATUSES);
export const runTrigger = pgEnum('run_trigger', RUN_TRIGGERS);
export const messageRole = pgEnum('message_role', MESSAGE_ROLES);

const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
const userId = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    // Null until the AI-generated title is ready; the UI shows "New chat".
    title: text('title'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('conversations_user_updated_idx').on(t.userId, t.updatedAt.desc())],
);

// Source of truth for run state (immediate and scheduled). The job queue only delivers runIds.
export const agentRuns = pgTable(
  'agent_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: userId(),
    trigger: runTrigger('trigger').notNull(),
    parentRunId: uuid('parent_run_id'),
    prompt: text('prompt'),
    timezone: text('timezone').notNull(),
    status: runStatus('status').notNull(),
    runAt: timestamp('run_at', { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    createdAt: createdAt(),
  },
  (t) => [
    index('agent_runs_conversation_created_idx').on(t.conversationId, t.createdAt),
    index('agent_runs_status_run_at_idx').on(t.status, t.runAt),
    // At most one active user-triggered run per conversation (enforces 409 RUN_IN_PROGRESS without races).
    // DDL can't take bind parameters, so values are literals; keep them in sync with ACTIVE_RUN_STATUSES.
    uniqueIndex('agent_runs_one_active_user_run_idx')
      .on(t.conversationId)
      .where(sql`${t.trigger} = 'user_message' AND ${t.status} IN ('queued', 'running')`),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: userId(),
    role: messageRole('role').notNull(),
    content: text('content').notNull(),
    agentRunId: uuid('agent_run_id').references(() => agentRuns.id, { onDelete: 'set null' }),
    sources: jsonb('sources').$type<{ title: string; url: string }[]>(),
    clientRequestId: uuid('client_request_id'),
    createdAt: createdAt(),
  },
  (t) => [
    index('messages_conversation_created_idx').on(t.conversationId, t.createdAt),
    // Last line of defence: a run can never produce two results.
    uniqueIndex('messages_one_result_per_run_idx')
      .on(t.agentRunId)
      .where(sql`${t.role} = 'assistant'`),
    uniqueIndex('messages_idempotency_idx').on(t.userId, t.clientRequestId),
  ],
);
