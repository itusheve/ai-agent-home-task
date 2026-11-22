import type { ConversationDetail, Message, Run } from '@app/shared';

export type TimelineItem = { kind: 'message'; message: Message } | { kind: 'run'; run: Run };

const showsCard = (run: Run) => run.trigger === 'schedule' || run.status !== 'succeeded';

const runTime = (run: Run) => Date.parse(run.trigger === 'schedule' ? run.runAt : run.createdAt);

export function buildTimeline({ messages, runs }: ConversationDetail): TimelineItem[] {
  const items: TimelineItem[] = [
    ...messages.map((message) => ({ kind: 'message' as const, message })),
    ...runs.filter(showsCard).map((run) => ({ kind: 'run' as const, run })),
  ];
  const time = (item: TimelineItem) =>
    item.kind === 'message' ? Date.parse(item.message.createdAt) : runTime(item.run);
  return items.sort((a, b) => time(a) - time(b) || (a.kind === 'message' ? -1 : 1));
}
