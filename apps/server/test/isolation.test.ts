import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  createUser,
  expectError,
  parseDetail,
  parseSubmitted,
  type TestUser,
} from './helpers/api.ts';
import { createTestApp } from './helpers/test-app.ts';

describe('isolation between users', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let alice: TestUser;
  let bob: TestUser;
  let aliceConversationId: string;
  const secret = 'Alice private research topic';

  beforeAll(async () => {
    ctx = await createTestApp();
    alice = await createUser(ctx.app);
    bob = await createUser(ctx.app);
    aliceConversationId = parseSubmitted(await alice.startConversation(secret)).conversation.id;
  });
  afterAll(async () => {
    await ctx.close();
  });

  it("does not list another user's conversations", async () => {
    const response = await bob.listConversations();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ conversations: [] });
  });

  it("reports another user's conversation as not found, without leaking its content", async () => {
    const response = await bob.getConversation(aliceConversationId);

    expectError(response, 404, 'CONVERSATION_NOT_FOUND');
    expect(response.body).not.toContain(secret);
  });

  it("rejects posting into another user's conversation and stores nothing", async () => {
    const response = await bob.sendMessage(aliceConversationId, 'injected by bob');

    expectError(response, 404, 'CONVERSATION_NOT_FOUND');
    const { messages, runs } = parseDetail(await alice.getConversation(aliceConversationId));
    expect(messages.map((m) => m.content)).toEqual([secret]);
    expect(runs).toHaveLength(1);
  });

  it('a missing conversation looks exactly like a foreign one', async () => {
    const missing = await bob.getConversation('00000000-0000-4000-8000-000000000000');

    expectError(missing, 404, 'CONVERSATION_NOT_FOUND');
  });

  it("cannot replay another user's idempotency key to read their message", async () => {
    const key = crypto.randomUUID();
    parseSubmitted(await alice.startConversation('alice keyed message', key));

    // Same key from Bob is scoped to Bob: it creates Bob's own conversation, not a replay of Alice's.
    const bobResult = parseSubmitted(await bob.startConversation('bob message', key));

    expect(bobResult.message.content).toBe('bob message');
  });
});
