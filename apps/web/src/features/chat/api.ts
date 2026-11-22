import {
  conversationDetailResponseSchema,
  conversationListResponseSchema,
  IDEMPOTENCY_HEADER,
  submittedMessageResponseSchema,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export function useConversation(conversationId: string) {
  return useQuery({
    queryKey: conversationKeys.detail(conversationId),
    queryFn: () =>
      apiFetch(`/api/conversations/${conversationId}`, {
        schema: conversationDetailResponseSchema,
      }),
  });
}

interface SubmitVariables {
  content: string;
  idempotencyKey: string;
}

/**
 * Starts a conversation (no id) or sends into an existing one. Each send gets its own
 * Idempotency-Key, kept across automatic retries, so a retry can never create a duplicate.
 */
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
