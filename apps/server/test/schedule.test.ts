import { afterEach, describe, expect, it } from '@jest/globals';
import { createUser, parseDetail, parseSubmitted, type TestUser } from './helpers/api.ts';
import { callTool, fakeSearch, say, scriptedModel, type Step, waitFor } from './helpers/fakes.ts';
import { createTestApp, type TestApp } from './helpers/test-app.ts';

const TASK = 'Search for NVIDIA stock news and report the trend';

/** Waits until the conversation has a run matching `predicate`, and returns the conversation. */
const waitForRun = (
  user: TestUser,
  conversationId: string,
  predicate: (run: { trigger: string; status: string }) => boolean,
) =>
  waitFor(async () => {
    const detail = parseDetail(await user.getConversation(conversationId));
    return detail.runs.some(predicate) ? detail : undefined;
  });

describe('scheduled actions', () => {
  let ctx: TestApp | undefined;
  afterEach(async () => {
    await ctx?.close();
    ctx = undefined;
  });

  async function start(steps: Step[], maxPerRun = 3) {
    const scripted = scriptedModel(steps);
    const search = fakeSearch([
      {
        title: 'NVDA weekly',
        url: 'https://news.example.com/nvda',
        snippet: 'NVDA rose 6% this week.',
      },
    ]);
    ctx = await createTestApp({
      providers: { model: scripted.model, search },
      // Short real delays so the durable path (delayed job → claim → result) runs end to end.
      scheduling: { minDelaySeconds: 1, maxPerRun },
    });
    const user = await createUser(ctx.app);
    const { conversation, run } = parseSubmitted(
      await user.startConversation(`In 1 second, ${TASK.toLowerCase()}.`),
    );
    return { ...scripted, search, user, conversationId: conversation.id, parentRunId: run.id };
  }

  it('runs the action later and reports back to the original conversation, once', async () => {
    const { user, conversationId, parentRunId, agentCalls, search } = await start([
      callTool('schedule_action', { task: TASK, delaySeconds: 1 }),
      say("Scheduled: I'll report the NVIDIA trend in 1 second."),
      callTool('web_search', { query: 'NVIDIA stock news this week' }),
      say('NVIDIA is trending up: +6% this week [1].'),
    ]);

    // The scheduling run finishes first, leaving a `scheduled` child visible in the conversation.
    const scheduled = await waitForRun(user, conversationId, (r) => r.trigger === 'schedule');
    const child = scheduled.runs.find((r) => r.trigger === 'schedule');
    expect(child).toMatchObject({ parentRunId, prompt: TASK });

    const done = await waitForRun(
      user,
      conversationId,
      (r) => r.trigger === 'schedule' && r.status === 'succeeded',
    );
    const result = done.messages.filter((m) => m.agentRunId === child?.id);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      role: 'assistant',
      content: 'NVIDIA is trending up: +6% this week [1].',
      sources: [{ title: 'NVDA weekly', url: 'https://news.example.com/nvda' }],
    });
    expect(search.search).toHaveBeenCalledTimes(1);

    // The scheduled run got the task as its instruction and no way to schedule again.
    const scheduledRunCall = agentCalls()[2];
    expect(JSON.stringify(scheduledRunCall?.prompt)).toContain(`Scheduled task`);
    expect(scheduledRunCall?.tools?.map((t) => t.name)).toEqual(['web_search']);
    expect(
      agentCalls()[0]
        ?.tools?.map((t) => t.name)
        .sort(),
    ).toEqual(['schedule_action', 'web_search']);

    // Still exactly one result after more polling intervals (no duplicate delivery).
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const later = parseDetail(await user.getConversation(conversationId));
    expect(later.messages.filter((m) => m.agentRunId === child?.id)).toHaveLength(1);
  });

  it('rejects out-of-range times and enforces the per-run cap, telling the model why', async () => {
    const { user, conversationId, agentCalls } = await start(
      [
        callTool('schedule_action', { task: TASK, delaySeconds: 365 * 24 * 3600 }),
        callTool('schedule_action', { task: 'first', delaySeconds: 60 }),
        callTool('schedule_action', { task: 'second', delaySeconds: 60 }),
        say('I scheduled one task; the others were rejected.'),
      ],
      1,
    );

    const detail = await waitForRun(
      user,
      conversationId,
      (r) => r.trigger === 'user_message' && r.status === 'succeeded',
    );

    const children = detail.runs.filter((r) => r.trigger === 'schedule');
    expect(children.map((r) => r.prompt)).toEqual(['first']);
    const seenByModel = JSON.stringify(agentCalls().at(-1)?.prompt);
    expect(seenByModel).toContain('The time must be within 7 days.');
    expect(seenByModel).toContain('At most 1 tasks can be scheduled per request.');
  });
});
