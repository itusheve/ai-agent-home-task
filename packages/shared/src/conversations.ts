import { z } from 'zod';
import { MESSAGE_ROLES, RUN_STATUSES, RUN_TRIGGERS } from './run-status.ts';

export const MESSAGE_MAX_LENGTH = 8000;

const isValidTimeZone = (timeZone: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
};

/** IANA time zone from the browser; it ends up in prompts, so it's validated, never trusted. */
export const timezoneSchema = z.string().max(64).refine(isValidTimeZone, 'Unknown time zone');

export const sendMessageBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(MESSAGE_MAX_LENGTH, `Message must be at most ${MESSAGE_MAX_LENGTH} characters`),
  timezone: timezoneSchema,
});
export type SendMessageBody = z.infer<typeof sendMessageBodySchema>;

/** Client-generated per send; lets a retried POST (e.g. after an instance switch) return the original result. */
export const IDEMPOTENCY_HEADER = 'idempotency-key';

const isoDate = z.iso.datetime();

export const conversationSchema = z.object({
  id: z.uuid(),
  title: z.string().nullable(),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type Conversation = z.infer<typeof conversationSchema>;

export const sourceSchema = z.object({ title: z.string(), url: z.string() });
export type Source = z.infer<typeof sourceSchema>;

export const messageSchema = z.object({
  id: z.uuid(),
  role: z.enum(MESSAGE_ROLES),
  content: z.string(),
  agentRunId: z.uuid().nullable(),
  sources: z.array(sourceSchema).nullable(),
  createdAt: isoDate,
});
export type Message = z.infer<typeof messageSchema>;

export const runSchema = z.object({
  id: z.uuid(),
  trigger: z.enum(RUN_TRIGGERS),
  status: z.enum(RUN_STATUSES),
  parentRunId: z.uuid().nullable(),
  prompt: z.string().nullable(),
  runAt: isoDate,
  startedAt: isoDate.nullable(),
  finishedAt: isoDate.nullable(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  createdAt: isoDate,
});
export type Run = z.infer<typeof runSchema>;

export const conversationListResponseSchema = z.object({
  conversations: z.array(conversationSchema),
});

export const conversationDetailResponseSchema = z.object({
  conversation: conversationSchema,
  messages: z.array(messageSchema),
  runs: z.array(runSchema),
});
export type ConversationDetail = z.infer<typeof conversationDetailResponseSchema>;

/** Returned by both "start conversation" and "send message". */
export const submittedMessageResponseSchema = z.object({
  conversation: conversationSchema,
  message: messageSchema,
  run: runSchema,
});
export type SubmittedMessage = z.infer<typeof submittedMessageResponseSchema>;
