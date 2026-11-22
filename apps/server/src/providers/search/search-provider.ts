export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchProvider {
  search(query: string, options: { signal: AbortSignal | undefined }): Promise<SearchResult[]>;
}
