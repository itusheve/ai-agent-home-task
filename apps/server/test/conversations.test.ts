import { conversationListResponseSchema } from '@app/shared';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  createUser,
  expectError,
  parseDetail,
  parseSubmitted,
  type TestUser,
} from './helpers/api.ts';
import { createTestApp } from './helpers/test-app.ts';

describe('conversations and messages', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let user: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
    user = await createUser(ctx.app);
  });
  afterAll(async () => {
    await ctx.close();
  });

  /** Stand-in for the worker (Phase 4): marks a run as finished. */
  const finishRun = (runId: string) =>
    ctx.database.pool.query(`UPDATE agent_runs SET status = 'succeeded' WHERE id = $1`, [runId]);

  it('starts a conversation with its first message and a queued run', async () => {
    const { conversation, message, run } = parseSubmitted(
      await user.startConversation('  What is NVIDIA trading at?  '),
    );

    expect(conversation.title).toBeNull();
    expect(message).toMatchObject({
      role: 'user',
      content: 'What is NVIDIA trading at?',
      agentRunId: run.id,
    });
    expect(run).toMatchObject({ trigger: 'user_message', status: 'queued' });

    const detail = parseDetail(await user.getConversation(conversation.id));
    expect(detail.messages.map((m) => m.id)).toEqual([message.id]);
    expect(detail.runs.map((r) => r.id)).toEqual([run.id]);
  });

  it('rejects a new message while the previous run is still active (409), then accepts it', async () => {
    const first = parseSubmitted(await user.startConversation('first'));

    expectError(await user.sendMessage(first.conversation.id, 'too soon'), 409, 'RUN_IN_PROGRESS');

    await finishRun(first.run.id);
    const second = parseSubmitted(await user.sendMessage(first.conversation.id, 'now'));
    expect(second.conversation.id).toBe(first.conversation.id);

    const detail = parseDetail(await user.getConversation(first.conversation.id));
    expect(detail.messages.map((m) => m.content)).toEqual(['first', 'now']);
  });

  it('allows only one of several concurrent sends to start a run', async () => {
    const { conversation, run } = parseSubmitted(await user.startConversation('setup'));
    await finishRun(run.id);

    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, i) => user.sendMessage(conversation.id, `parallel ${i}`)),
    );

    expect(responses.filter((r) => r.statusCode === 202)).toHaveLength(1);
    expect(responses.filter((r) => r.statusCode === 409)).toHaveLength(4);
  });

  it('lists conversations with the most recently active first', async () => {
    const older = parseSubmitted(await user.startConversation('older'));
    const newer = parseSubmitted(await user.startConversation('newer'));
    await finishRun(older.run.id);
    parseSubmitted(await user.sendMessage(older.conversation.id, 'bump'));

    const { conversations } = conversationListResponseSchema.parse(
      (await user.listConversations()).json(),
    );
    const ids = conversations.map((c) => c.id);
    expect(ids.indexOf(older.conversation.id)).toBeLessThan(ids.indexOf(newer.conversation.id));
  });

  describe('idempotency (safe retries after an instance or port switch)', () => {
    it('returns the original result for a retried start instead of creating a duplicate', async () => {
      const key = crypto.randomUUID();
      const before = (await user.listConversations()).json<{ conversations: unknown[] }>();

      const first = parseSubmitted(await user.startConversation('retry me', key));
      const retried = parseSubmitted(await user.startConversation('retry me', key));

      expect(retried).toEqual(first);
      const after = (await user.listConversations()).json<{ conversations: unknown[] }>();
      expect(after.conversations).toHaveLength(before.conversations.length + 1);
    });

    it('deduplicates concurrent retries of the same send', async () => {
      const { conversation, run } = parseSubmitted(await user.startConversation('base'));
      await finishRun(run.id);
      const key = crypto.randomUUID();

      const responses = await Promise.all([
        user.sendMessage(conversation.id, 'once', key),
        user.sendMessage(conversation.id, 'once', key),
        user.sendMessage(conversation.id, 'once', key),
      ]);

      const messageIds = new Set(responses.map((r) => parseSubmitted(r).message.id));
      expect(messageIds.size).toBe(1);
      const detail = parseDetail(await user.getConversation(conversation.id));
      expect(detail.messages.filter((m) => m.content === 'once')).toHaveLength(1);
    });

    it('rejects reusing a key for a different conversation', async () => {
      const key = crypto.randomUUID();
      parseSubmitted(await user.startConversation('keyed', key));
      const other = parseSubmitted(await user.startConversation('other'));

      expectError(
        await user.sendMessage(other.conversation.id, 'keyed', key),
        422,
        'IDEMPOTENCY_KEY_REUSED',
      );
    });
  });

  describe('validation', () => {
    it.each([
      ['empty content', { content: '   ', timezone: 'UTC' }],
      ['content too long', { content: 'x'.repeat(8001), timezone: 'UTC' }],
      ['unknown time zone', { content: 'hi', timezone: 'Mars/Olympus' }],
    ])('rejects %s with 400', async (_label, payload) => {
      expectError(await user.post('/api/conversations', payload), 400, 'VALIDATION_ERROR');
    });

    it('rejects a malformed conversation id with 400', async () => {
      expectError(await user.getConversation('not-a-uuid'), 400, 'VALIDATION_ERROR');
    });
  });

  it('requires a session for every conversation route', async () => {
    const unauthenticated = await ctx.app.inject({ method: 'GET', url: '/api/conversations' });
    expectError(unauthenticated, 401, 'UNAUTHENTICATED');
  });
});
