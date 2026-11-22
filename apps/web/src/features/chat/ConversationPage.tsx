import { isActiveRunStatus } from '@app/shared';
import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { isApiError } from '../../api/client.ts';
import { useConversation, useRefreshListWhenRunsFinish, useSubmitMessage } from './api.ts';
import { Composer } from './Composer.tsx';
import { MessageBubble } from './MessageBubble.tsx';
import { RunCard } from './RunCard.tsx';
import { buildTimeline } from './timeline.ts';

export function ConversationPage() {
  const { conversationId = '' } = useParams();
  // Remount per conversation so mutation and scroll state never leak between chats.
  return <Conversation key={conversationId} conversationId={conversationId} />;
}

function Conversation({ conversationId }: { conversationId: string }) {
  const conversation = useConversation(conversationId);
  const submitMessage = useSubmitMessage(conversationId);
  const bottomRef = useRef<HTMLDivElement>(null);
  useRefreshListWhenRunsFinish(conversation.data);

  const timeline = conversation.data ? buildTimeline(conversation.data) : [];
  const pendingContent = submitMessage.isPending ? submitMessage.variables.content : undefined;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [timeline.length, pendingContent]);

  if (conversation.isPending) {
    return <p className="p-8 text-sm text-gray-500">Loading conversation…</p>;
  }
  if (
    isApiError(conversation.error, 'CONVERSATION_NOT_FOUND') ||
    isApiError(conversation.error, 'VALIDATION_ERROR')
  ) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-gray-600">
        <p>Conversation not found.</p>
        <Link to="/" className="font-medium text-gray-900 underline">
          Start a new chat
        </Link>
      </div>
    );
  }
  if (conversation.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-gray-600">
        <p>{conversation.error.message}</p>
        <button type="button" className="underline" onClick={() => void conversation.refetch()}>
          Retry
        </button>
      </div>
    );
  }

  const agentIsWorking = conversation.data.runs.some(
    (run) => run.trigger === 'user_message' && isActiveRunStatus(run.status),
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        {/* role="log": screen readers announce new messages and run status changes politely. */}
        <div
          role="log"
          aria-live="polite"
          aria-label="Conversation"
          className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6"
        >
          {timeline.map((item) =>
            item.kind === 'message' ? (
              <MessageBubble key={item.message.id} message={item.message} />
            ) : (
              <RunCard key={item.run.id} run={item.run} />
            ),
          )}
          {pendingContent && (
            <MessageBubble
              message={{ role: 'user', content: pendingContent, sources: null }}
              pending
            />
          )}
          <div ref={bottomRef} />
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <Composer
          onSubmit={submitMessage.submit}
          disabled={agentIsWorking || submitMessage.isPending}
          disabledReason="The agent is working on your previous message…"
          error={submitMessage.error?.message}
        />
      </div>
    </div>
  );
}
