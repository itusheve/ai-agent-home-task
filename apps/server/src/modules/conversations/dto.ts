import type { Conversation, Message, Run } from '@app/shared';
import type { MessageRow } from '../messages/repository.ts';
import type { RunRow } from '../runs/repository.ts';
import type { ConversationRow } from './repository.ts';

// DB rows -> API DTOs (shared schemas). Dates cross the wire as ISO strings.

const iso = (date: Date) => date.toISOString();
const isoOrNull = (date: Date | null) => (date ? date.toISOString() : null);

export const toConversationDto = (row: ConversationRow): Conversation => ({
  id: row.id,
  title: row.title,
  createdAt: iso(row.createdAt),
  updatedAt: iso(row.updatedAt),
});

export const toMessageDto = (row: MessageRow): Message => ({
  id: row.id,
  role: row.role,
  content: row.content,
  agentRunId: row.agentRunId,
  sources: row.sources,
  createdAt: iso(row.createdAt),
});

export const toRunDto = (row: RunRow): Run => ({
  id: row.id,
  trigger: row.trigger,
  status: row.status,
  parentRunId: row.parentRunId,
  prompt: row.prompt,
  runAt: iso(row.runAt),
  startedAt: isoOrNull(row.startedAt),
  finishedAt: isoOrNull(row.finishedAt),
  errorCode: row.errorCode,
  errorMessage: row.errorMessage,
  createdAt: iso(row.createdAt),
});
