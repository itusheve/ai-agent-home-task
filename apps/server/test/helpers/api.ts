import {
  type ConversationDetail,
  conversationDetailResponseSchema,
  isFinishedRunStatus,
  errorResponseSchema,
  submittedMessageResponseSchema,
} from '@app/shared';
import { expect } from '@jest/globals';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { joinAndGetCookie } from './auth.ts';
import { waitFor } from './fakes.ts';
import { TEST_APP_URL } from './test-app.ts';

const TIMEZONE = 'Europe/London';
let userCounter = 0;

export async function createUser(app: FastifyInstance) {
  userCounter += 1;
  const email = `user${userCounter}-${Date.now()}@example.com`;
  const cookie = await joinAndGetCookie(app, { email, password: 'test-password-123' });
  const headers = (extra: Record<string, string> = {}) => ({
    cookie,
    origin: TEST_APP_URL,
    ...extra,
  });

  return {
    email,
    cookie,
    post: (url: string, payload: object) =>
      app.inject({ method: 'POST', url, headers: headers(), payload }),
    listConversations: () =>
      app.inject({ method: 'GET', url: '/api/conversations', headers: headers() }),
    getConversation: (id: string) =>
      app.inject({ method: 'GET', url: `/api/conversations/${id}`, headers: headers() }),
    startConversation: (content: string, idempotencyKey?: string) =>
      app.inject({
        method: 'POST',
        url: '/api/conversations',
        headers: headers(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
        payload: { content, timezone: TIMEZONE },
      }),
    sendMessage: (conversationId: string, content: string, idempotencyKey?: string) =>
      app.inject({
        method: 'POST',
        url: `/api/conversations/${conversationId}/messages`,
        headers: headers(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
        payload: { content, timezone: TIMEZONE },
      }),
  };
}

export type TestUser = Awaited<ReturnType<typeof createUser>>;

export function parseSubmitted(response: LightMyRequestResponse) {
  expect(response.statusCode).toBe(202);
  return submittedMessageResponseSchema.parse(response.json());
}

export function parseDetail(response: LightMyRequestResponse) {
  expect(response.statusCode).toBe(200);
  return conversationDetailResponseSchema.parse(response.json());
}

export function expectError(response: LightMyRequestResponse, status: number, code: string) {
  expect(response.statusCode).toBe(status);
  expect(errorResponseSchema.parse(response.json()).error.code).toBe(code);
}

export function waitForConversation(
  user: TestUser,
  conversationId: string,
  isReady: (detail: ConversationDetail) => boolean,
) {
  return waitFor(async () => {
    const detail = parseDetail(await user.getConversation(conversationId));
    return isReady(detail) ? detail : undefined;
  });
}

export function waitForFinishedRun(user: TestUser, conversationId: string) {
  return waitForConversation(user, conversationId, (detail) => {
    const run = detail.runs.at(-1);
    return run !== undefined && isFinishedRunStatus(run.status);
  });
}
