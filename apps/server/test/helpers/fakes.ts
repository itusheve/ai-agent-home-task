import { jest } from '@jest/globals';
import type { LanguageModelV4GenerateResult } from '@ai-sdk/provider';
import { MockLanguageModelV4 } from 'ai/test';
import type { SearchProvider, SearchResult } from '../../src/providers/search/search-provider.ts';

// --- Language model -----------------------------------------------------------------------

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

const textResult = (text: string): LanguageModelV4GenerateResult => ({
  content: [{ type: 'text', text }],
  finishReason: { unified: 'stop', raw: 'stop' },
  usage,
  warnings: [],
});

const toolCallResult = (toolName: string, input: object): LanguageModelV4GenerateResult => ({
  content: [
    {
      type: 'tool-call',
      toolCallId: `call-${crypto.randomUUID()}`,
      toolName,
      input: JSON.stringify(input),
    },
  ],
  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
  usage,
  warnings: [],
});

/** One scripted model response for an agent step. */
export type Step =
  | { text: string }
  | { toolCall: { name: string; input: object } }
  | { error: Error }
  | { hangUntilAborted: true };

export const say = (text: string): Step => ({ text });
export const callTool = (name: string, input: object): Step => ({ toolCall: { name, input } });

/**
 * A mock model that plays `steps` in order for agent calls (calls that offer tools) and answers
 * title requests (calls without tools) with `title`. The last step repeats if the script runs out.
 */
export function scriptedModel(steps: Step[], { title = 'Scripted title' } = {}) {
  let next = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async ({ tools, abortSignal }) => {
      if (!tools?.length) return textResult(title);
      const step = steps[Math.min(next, steps.length - 1)];
      next += 1;
      if (!step) throw new Error('scriptedModel needs at least one step');
      if ('error' in step) throw step.error;
      if ('hangUntilAborted' in step) {
        return new Promise<never>((_, reject) => {
          abortSignal?.addEventListener('abort', () => {
            reject(abortSignal.reason as Error);
          });
        });
      }
      return 'text' in step
        ? textResult(step.text)
        : toolCallResult(step.toolCall.name, step.toolCall.input);
    },
  });
  /** Agent calls only (excludes title generation). */
  const agentCalls = () => model.doGenerateCalls.filter((call) => call.tools?.length);
  return { model, agentCalls };
}

// --- Search -------------------------------------------------------------------------------

export function fakeSearch(results: SearchResult[] | Error) {
  const search = jest.fn<SearchProvider['search']>(() =>
    results instanceof Error ? Promise.reject(results) : Promise.resolve(results),
  );
  return { search } satisfies SearchProvider;
}

// --- Polling ------------------------------------------------------------------------------

/** Polls until `check` returns a value (not undefined) or the timeout elapses. */
export async function waitFor<T>(
  check: () => Promise<T | undefined>,
  { timeoutMs = 10_000, intervalMs = 100 } = {},
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error(`waitFor timed out after ${timeoutMs}ms`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
