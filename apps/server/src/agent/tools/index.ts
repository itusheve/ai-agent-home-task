import type { Logger } from 'pino';
import type { SearchProvider } from '../../providers/search/search-provider.ts';
import type { SourceCollector } from '../sources.ts';
import { createWebSearchTool } from './web-search.ts';

/** Everything a tool may use, provided by the run being executed (never by model output). */
export interface ToolContext {
  search: SearchProvider;
  sources: SourceCollector;
  log: Logger;
}

/** The tool registry: adding a tool means adding a file and one line here. */
export function buildTools(ctx: ToolContext) {
  return {
    web_search: createWebSearchTool(ctx),
  };
}
