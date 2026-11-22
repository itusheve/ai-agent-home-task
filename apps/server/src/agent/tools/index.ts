import type { Logger } from 'pino';
import type { SearchProvider } from '../../providers/search/search-provider.ts';
import type { SourceCollector } from '../sources.ts';
import {
  createScheduleActionTool,
  type ScheduleFn,
  type SchedulingPolicy,
} from './schedule-action.ts';
import { createWebSearchTool } from './web-search.ts';

/**
 * Everything a tool may use, provided by the run being executed (never by model output), so a
 * tool can only act within that run's own user and conversation.
 */
export interface ToolContext {
  search: SearchProvider;
  sources: SourceCollector;
  timezone: string;
  log: Logger;
  /** Present only for runs allowed to schedule; scheduled runs get no schedule_action tool. */
  scheduling?: { schedule: ScheduleFn; policy: SchedulingPolicy };
}

/** The tool registry: adding a tool means adding a file and one line here. */
export function buildTools(ctx: ToolContext) {
  return {
    web_search: createWebSearchTool(ctx),
    ...(ctx.scheduling && {
      schedule_action: createScheduleActionTool({ ...ctx.scheduling, timezone: ctx.timezone }),
    }),
  };
}
