export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

/** Web search behind an interface, so the agent is provider-agnostic and tests use a fake. */
export interface SearchProvider {
  search(query: string, options: { signal: AbortSignal | undefined }): Promise<SearchResult[]>;
}
