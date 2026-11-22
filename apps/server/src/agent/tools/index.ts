import type { Logger } from 'pino';
import type { SearchProvider } from '../../providers/search/search-provider.ts';
import type { SourceCollector } from '../sources.ts';
import {
  createScheduleActionTool,
  type ScheduleFn,
  type SchedulingPolicy,
} from './schedule-action.ts';
import { createWebSearchTool } from './web-search.ts';

export interface ToolContext {
  search: SearchProvider;
  sources: SourceCollector;
  timezone: string;
  log: Logger;
  scheduling?: { schedule: ScheduleFn; policy: SchedulingPolicy };
}

export function buildTools(ctx: ToolContext) {
  return {
    web_search: createWebSearchTool(ctx),
    ...(ctx.scheduling && {
      schedule_action: createScheduleActionTool({ ...ctx.scheduling, timezone: ctx.timezone }),
    }),
  };
}
