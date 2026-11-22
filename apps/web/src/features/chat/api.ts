import {
  type ConversationDetail,
  conversationDetailResponseSchema,
  conversationListResponseSchema,
  IDEMPOTENCY_HEADER,
  isActiveRunStatus,
  submittedMessageResponseSchema,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiFetch } from '../../api/client.ts';
import { retryTransientErrors } from '../../api/query-client.ts';

const conversationKeys = {
  list: ['conversations'] as const,
  detail: (id: string) => ['conversations', id] as const,
};

const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useConversations() {
  return useQuery({
    queryKey: conversationKeys.list,
    queryFn: () => apiFetch('/api/conversations', { schema: conversationListResponseSchema }),
  });
}

const ACTIVE_POLL_MS = 1500;
const SCHEDULED_POLL_MIN_MS = 2000;
const SCHEDULED_POLL_MAX_MS = 10_000;

function pollInterval(detail: ConversationDetail | undefined): number | false {
  if (!detail) return false;
  if (detail.runs.some((run) => isActiveRunStatus(run.status))) return ACTIVE_POLL_MS;
  const nextDue = Math.min(
    ...detail.runs.filter((run) => run.status === 'scheduled').map((run) => Date.parse(run.runAt)),
  );
  if (!Number.isFinite(nextDue)) return false;
  return Math.min(Math.max(nextDue - Date.now(), SCHEDULED_POLL_MIN_MS), SCHEDULED_POLL_MAX_MS);
}

export function useConversation(conversationId: string) {
  return useQuery({
    queryKey: conversationKeys.detail(conversationId),
    queryFn: () =>
      apiFetch(`/api/conversations/${conversationId}`, {
        schema: conversationDetailResponseSchema,
      }),
    refetchInterval: (query) => pollInterval(query.state.data),
    refetchIntervalInBackground: false,
  });
}

export function useRefreshListWhenRunsFinish(detail: ConversationDetail | undefined) {
  const queryClient = useQueryClient();
  const finishedCount = detail?.runs.filter(
    (run) => run.status === 'succeeded' || run.status === 'failed',
  ).length;
  useEffect(() => {
    if (finishedCount !== undefined) {
      void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
    }
  }, [finishedCount, queryClient]);
}

interface SubmitVariables {
  content: string;
  idempotencyKey: string;
}

export function useSubmitMessage(conversationId?: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ content, idempotencyKey }: SubmitVariables) =>
      apiFetch(
        conversationId ? `/api/conversations/${conversationId}/messages` : '/api/conversations',
        {
          method: 'POST',
          body: { content, timezone: browserTimezone() },
          headers: { [IDEMPOTENCY_HEADER]: idempotencyKey },
          schema: submittedMessageResponseSchema,
        },
      ),
    retry: retryTransientErrors,
    onSettled: (data) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationKeys.list }),
        data &&
          queryClient.invalidateQueries({
            queryKey: conversationKeys.detail(data.conversation.id),
          }),
      ]),
  });

  return {
    ...mutation,
    submit: (content: string) =>
      mutation.mutateAsync({ content, idempotencyKey: crypto.randomUUID() }),
  };
}
