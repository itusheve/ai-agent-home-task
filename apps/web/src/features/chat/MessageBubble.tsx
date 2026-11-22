import type { Message } from '@app/shared';
import { ExternalLink } from '../../components/ExternalLink.tsx';
import { AssistantMarkdown } from './AssistantMarkdown.tsx';

const hostname = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export function MessageBubble({
  message,
  pending = false,
}: {
  message: Pick<Message, 'role' | 'content' | 'sources'>;
  pending?: boolean;
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div
          className={`max-w-xl rounded-2xl bg-gray-900 px-4 py-2.5 text-sm whitespace-pre-wrap text-white ${
            pending ? 'opacity-60' : ''
          }`}
        >
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-2xl rounded-2xl bg-white px-4 py-3 text-sm text-gray-900 ring-1 ring-gray-200">
        <AssistantMarkdown content={message.content} />
        {message.sources && message.sources.length > 0 && (
          <div className="mt-3 border-t border-gray-100 pt-2">
            <p className="text-xs font-medium text-gray-500">Sources (from web search)</p>
            <ol className="mt-1 space-y-0.5 text-xs">
              {message.sources.map((source, index) => (
                <li key={source.url} className="flex gap-1.5">
                  <span className="text-gray-500">[{index + 1}]</span>
                  <ExternalLink href={source.url}>{source.title}</ExternalLink>
                  <span className="text-gray-400">{hostname(source.url)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
