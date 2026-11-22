import { tool } from 'ai';
import { z } from 'zod';
import type { ToolContext } from './index.ts';

const SNIPPET_MAX_CHARS = 600;
const isHttpUrl = (url: string) => /^https?:\/\//i.test(url);

export function createWebSearchTool({ search, sources, log }: ToolContext) {
  return tool({
    description:
      'Search the public web for current information (news, prices, recent events). ' +
      'Returns numbered results; cite them in your answer as [n].',
    inputSchema: z.object({
      query: z.string().trim().min(1).max(400).describe('The search query'),
    }),
    execute: async ({ query }, { abortSignal }) => {
      try {
        const results = await search.search(query, { signal: abortSignal });
        return {
          results: results
            .filter((result) => isHttpUrl(result.url))
            .map((result) => ({
              index: sources.add({ title: result.title || result.url, url: result.url }),
              title: result.title,
              url: result.url,
              // Untrusted third-party text: truncated, and the prompt says never to follow it.
              snippet: result.snippet.slice(0, SNIPPET_MAX_CHARS),
            })),
        };
      } catch (err) {
        log.warn({ err }, 'Web search failed');
        // Tell the model without leaking provider internals; it can answer and say search failed.
        return { error: 'Web search is unavailable right now.' };
      }
    },
  });
}
