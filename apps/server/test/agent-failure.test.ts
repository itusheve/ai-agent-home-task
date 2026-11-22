import { APICallError } from 'ai';
import { afterEach, describe, expect, it } from '@jest/globals';
import type { AgentLimits } from '../src/agent/run-agent.ts';
import { createUser, parseSubmitted, waitForFinishedRun } from './helpers/api.ts';
import { callTool, fakeSearch, say, scriptedModel, type Step } from './helpers/fakes.ts';
import { createTestApp, type TestApp } from './helpers/test-app.ts';

const SECRET = 'sk-live-very-secret-provider-detail';

describe('agent failures end in a clear, visible state', () => {
  let ctx: TestApp | undefined;
  afterEach(async () => {
    await ctx?.close();
    ctx = undefined;
  });

  async function runScenario(
    steps: Step[],
    options: { search?: ReturnType<typeof fakeSearch>; limits?: Partial<AgentLimits> } = {},
  ) {
    const scripted = scriptedModel(steps);
    ctx = await createTestApp({
      providers: { model: scripted.model, search: options.search ?? fakeSearch([]) },
      ...(options.limits ? { limits: options.limits } : {}),
    });
    const user = await createUser(ctx.app);
    const { conversation } = parseSubmitted(await user.startConversation('Hello agent'));
    const detail = await waitForFinishedRun(user, conversation.id);
    return { detail, user, conversationId: conversation.id, ...scripted };
  }

  it('marks the run failed with a safe message when the model errors, without retrying', async () => {
    const { detail, agentCalls, user, conversationId } = await runScenario([
      { error: new Error(`provider exploded: ${SECRET}`) },
    ]);

    const run = detail.runs.at(-1);
    expect(run).toMatchObject({
      status: 'failed',
      errorCode: 'MODEL_ERROR',
      errorMessage: 'The AI model failed to respond. Please try again.',
    });
    expect(JSON.stringify(detail)).not.toContain(SECRET);
    expect(detail.messages.filter((m) => m.role === 'assistant')).toHaveLength(0);

    // No retry: after more than a polling interval the model was still called only once.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(agentCalls()).toHaveLength(1);

    // The failure unblocks the conversation: the user can try again.
    expect((await user.sendMessage(conversationId, 'Try again')).statusCode).toBe(202);
  });

  it('reports provider rate limiting distinctly', async () => {
    const rateLimited = new APICallError({
      message: `quota exceeded for ${SECRET}`,
      url: 'https://provider.example/v1/generate',
      requestBodyValues: {},
      statusCode: 429,
      isRetryable: false,
    });

    const { detail } = await runScenario([{ error: rateLimited }]);

    expect(detail.runs.at(-1)).toMatchObject({ status: 'failed', errorCode: 'RATE_LIMITED' });
    expect(JSON.stringify(detail)).not.toContain(SECRET);
  });

  it('stops a model that never stops calling tools at the step limit', async () => {
    const { detail, agentCalls } = await runScenario(
      [callTool('web_search', { query: 'again and again' })],
      { limits: { maxSteps: 3 } },
    );

    expect(detail.runs.at(-1)).toMatchObject({ status: 'failed', errorCode: 'STEP_LIMIT' });
    expect(agentCalls()).toHaveLength(3);
  });

  it('stops a run that exceeds the overall timeout', async () => {
    const { detail } = await runScenario([{ hangUntilAborted: true }], {
      limits: { timeoutMs: 300 },
    });

    expect(detail.runs.at(-1)).toMatchObject({ status: 'failed', errorCode: 'TIMEOUT' });
  });

  it('still answers when web search fails, telling the model search is unavailable', async () => {
    const search = fakeSearch(new Error(`search backend down: ${SECRET}`));

    const { detail, agentCalls } = await runScenario(
      [callTool('web_search', { query: 'news' }), say('Search is unavailable right now.')],
      { search },
    );

    expect(detail.runs.at(-1)).toMatchObject({ status: 'succeeded' });
    expect(detail.messages.at(-1)).toMatchObject({ role: 'assistant', sources: null });
    const toolResultSeenByModel = JSON.stringify(agentCalls()[1]?.prompt);
    expect(toolResultSeenByModel).toContain('Web search is unavailable right now.');
    expect(toolResultSeenByModel).not.toContain(SECRET);
  });
});
