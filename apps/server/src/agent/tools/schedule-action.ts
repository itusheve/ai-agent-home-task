import { tool } from 'ai';
import { z } from 'zod';
import { formatInTimezone } from '../prompts.ts';

export interface SchedulingPolicy {
  minDelaySeconds: number;
  maxDelaySeconds: number;
  /** Per run: limits the blast radius of a confused or prompt-injected model. */
  maxPerRun: number;
}

export const DEFAULT_SCHEDULING_POLICY: SchedulingPolicy = {
  minDelaySeconds: 30,
  maxDelaySeconds: 7 * 24 * 60 * 60,
  maxPerRun: 3,
};

/** Creates the durable schedule; bound by the worker to the run being executed. */
export type ScheduleFn = (task: string, runAt: Date) => Promise<{ id: string; runAt: Date }>;

interface ScheduleToolDeps {
  schedule: ScheduleFn;
  policy: SchedulingPolicy;
  timezone: string;
}

const inputSchema = z
  .object({
    task: z
      .string()
      .trim()
      .min(1)
      .max(1000)
      .describe('What to do at that time, written as an instruction to yourself'),
    delaySeconds: z
      .number()
      .int()
      .positive()
      .optional()
      .describe(
        'Run after this many seconds. Prefer this for relative times ("in 2 minutes" = 120)',
      ),
    runAt: z.iso
      .datetime({ offset: true })
      .optional()
      .describe('Absolute ISO-8601 time with offset, for requests like "at 9am tomorrow"'),
  })
  .refine((input) => (input.delaySeconds === undefined) !== (input.runAt === undefined), {
    message: 'Provide exactly one of delaySeconds or runAt',
  });

export function createScheduleActionTool({ schedule, policy, timezone }: ScheduleToolDeps) {
  let scheduledInThisRun = 0;

  return tool({
    description:
      'Schedule a one-time task for yourself to perform later; its result is posted to this ' +
      'conversation. Use only when the user explicitly asks for something to happen later.',
    inputSchema,
    execute: async ({ task, delaySeconds, runAt }) => {
      const now = Date.now();
      const due =
        delaySeconds === undefined ? new Date(runAt ?? '') : new Date(now + delaySeconds * 1000);
      const secondsAhead = (due.getTime() - now) / 1000;

      // Bounds are enforced here, server-side, and reported back so the model can correct itself.
      if (Number.isNaN(secondsAhead)) return { error: 'Invalid time.' };
      if (secondsAhead < policy.minDelaySeconds) {
        return { error: `The time must be at least ${policy.minDelaySeconds} seconds from now.` };
      }
      if (secondsAhead > policy.maxDelaySeconds) {
        return { error: `The time must be within ${policy.maxDelaySeconds / 86_400} days.` };
      }
      if (scheduledInThisRun >= policy.maxPerRun) {
        return { error: `At most ${policy.maxPerRun} tasks can be scheduled per request.` };
      }

      scheduledInThisRun += 1;
      const run = await schedule(task, due);
      return {
        scheduled: true,
        runAtUtc: run.runAt.toISOString(),
        runAtLocal: formatInTimezone(run.runAt, timezone),
      };
    },
  });
}
