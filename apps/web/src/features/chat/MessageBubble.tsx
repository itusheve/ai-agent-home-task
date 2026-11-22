import type { MessageRole } from '@app/shared';

interface MessageBubbleProps {
  role: MessageRole;
  content: string;
  pending?: boolean;
}

export function MessageBubble({ role, content, pending = false }: MessageBubbleProps) {
  const isUser = role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-xl rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
          isUser ? 'bg-gray-900 text-white' : 'bg-white text-gray-900 ring-1 ring-gray-200'
        } ${pending ? 'opacity-60' : ''}`}
      >
        {content}
      </div>
    </div>
  );
}
