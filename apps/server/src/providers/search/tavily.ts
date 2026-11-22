import { tavily } from '@tavily/core';
import type { SearchProvider } from './search-provider.ts';

const MAX_RESULTS = 5;
const TIMEOUT_SECONDS = 15;

export function createTavilySearch(apiKey: string): SearchProvider {
  const client = tavily({ apiKey });
  return {
    async search(query) {
      const response = await client.search(query, {
        maxResults: MAX_RESULTS,
        timeout: TIMEOUT_SECONDS,
      });
      return response.results.map(({ title, url, content }) => ({ title, url, snippet: content }));
    },
  };
}
