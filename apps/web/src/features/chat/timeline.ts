import type { ConversationDetail, Message, Run } from '@app/shared';

export type TimelineItem = { kind: 'message'; message: Message } | { kind: 'run'; run: Run };

/**
 * One chronological list of messages and run cards. A succeeded run is represented by its
 * assistant message, so only runs that are pending, scheduled or failed get a card.
 * On equal timestamps (a message and its run share a transaction) the message comes first.
 */
export function buildTimeline({ messages, runs }: ConversationDetail): TimelineItem[] {
  const items: TimelineItem[] = [
    ...messages.map((message) => ({ kind: 'message' as const, message })),
    ...runs
      .filter((run) => run.status !== 'succeeded')
      .map((run) => ({ kind: 'run' as const, run })),
  ];
  const time = (item: TimelineItem) =>
    Date.parse(item.kind === 'message' ? item.message.createdAt : item.run.createdAt);
  return items.sort((a, b) => time(a) - time(b) || (a.kind === 'message' ? -1 : 1));
}
