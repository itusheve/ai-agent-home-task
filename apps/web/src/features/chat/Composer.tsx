import { MESSAGE_MAX_LENGTH } from '@app/shared';
import { type KeyboardEvent, useState } from 'react';

interface ComposerProps {
  onSubmit: (content: string) => Promise<unknown>;
  disabled?: boolean;
  disabledReason?: string;
  error?: string;
  autoFocus?: boolean;
}

/** Message input: Enter sends, Shift+Enter adds a newline. Text is kept if sending fails. */
export function Composer({
  onSubmit,
  disabled = false,
  disabledReason,
  error,
  autoFocus,
}: ComposerProps) {
  const [content, setContent] = useState('');
  const canSend = !disabled && content.trim().length > 0;

  const send = async () => {
    if (!canSend) return;
    try {
      await onSubmit(content.trim());
      setContent('');
    } catch {
      // The error is shown via `error`; keep the text so the user can retry.
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      className="space-y-2"
    >
      {(error ?? (disabled && disabledReason)) && (
        <p role="alert" className="text-xs text-gray-600">
          {error ?? disabledReason}
        </p>
      )}
      <div className="flex items-end gap-2 rounded-2xl bg-white p-2 ring-1 ring-gray-300 focus-within:ring-gray-500">
        <textarea
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
          }}
          onKeyDown={onKeyDown}
          rows={1}
          maxLength={MESSAGE_MAX_LENGTH}
          placeholder="Ask the agent anything…"
          aria-label="Message"
          autoFocus={autoFocus}
          className="max-h-48 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm focus:outline-none [field-sizing:content]"
        />
        <button
          type="submit"
          disabled={!canSend}
          className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </form>
  );
}
