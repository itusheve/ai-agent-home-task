import type { ConversationDetail, Message, Run } from '@app/shared';

export type TimelineItem = { kind: 'message'; message: Message } | { kind: 'run'; run: Run };

/** A user-triggered run that succeeded is represented by its answer alone. */
const showsCard = (run: Run) => run.trigger === 'schedule' || run.status !== 'succeeded';

/**
 * Scheduled runs sit where they happen (their run time), not where they were created (mid-way
 * through the scheduling run). A pending one is in the future, so it sorts to the bottom; once it
 * has run, its card sits just before its answer.
 */
const runTime = (run: Run) => Date.parse(run.trigger === 'schedule' ? run.runAt : run.createdAt);

/**
 * One chronological list of messages and run cards. On equal timestamps (a message and its run
 * share a transaction) the message comes first.
 */
export function buildTimeline({ messages, runs }: ConversationDetail): TimelineItem[] {
  const items: TimelineItem[] = [
    ...messages.map((message) => ({ kind: 'message' as const, message })),
    ...runs.filter(showsCard).map((run) => ({ kind: 'run' as const, run })),
  ];
  const time = (item: TimelineItem) =>
    item.kind === 'message' ? Date.parse(item.message.createdAt) : runTime(item.run);
  return items.sort((a, b) => time(a) - time(b) || (a.kind === 'message' ? -1 : 1));
}
