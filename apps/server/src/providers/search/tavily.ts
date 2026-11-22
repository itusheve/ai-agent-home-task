import { tavily } from '@tavily/core';
import type { SearchProvider } from './search-provider.ts';

const MAX_RESULTS = 5;
const TIMEOUT_SECONDS = 15;

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

/** Some results arrive HTML-escaped; the UI renders text (never HTML), so decode the basics. */
const decodeEntities = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity);

export function createTavilySearch(apiKey: string): SearchProvider {
  const client = tavily({ apiKey });
  return {
    async search(query) {
      const response = await client.search(query, {
        maxResults: MAX_RESULTS,
        timeout: TIMEOUT_SECONDS,
      });
      return response.results.map(({ title, url, content }) => ({
        title: decodeEntities(title),
        url,
        snippet: decodeEntities(content),
      }));
    },
  };
}
