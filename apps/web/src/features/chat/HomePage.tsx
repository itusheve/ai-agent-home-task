import { useNavigate } from 'react-router';
import { useSubmitMessage } from './api.ts';
import { Composer } from './Composer.tsx';

const EXAMPLE_PROMPTS = [
  "Search for NVIDIA's current stock value.",
  'In 2 minutes, search for NVIDIA stock news and report the trend.',
  'What are the top technology headlines today?',
];

/** Empty state: no conversation selected. Sending creates a conversation and opens it. */
export function HomePage() {
  const navigate = useNavigate();
  const submitMessage = useSubmitMessage();

  const start = async (content: string) => {
    const { conversation } = await submitMessage.submit(content);
    await navigate(`/c/${conversation.id}`);
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col justify-center gap-8 px-4 py-10">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold">What can I help with?</h1>
        <p className="text-sm text-gray-600">
          The agent can search the web for current information and schedule work for later.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={submitMessage.isPending}
            onClick={() => void start(prompt).catch(() => undefined)}
            className="rounded-xl bg-white p-3 text-left text-sm text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      <Composer
        onSubmit={start}
        disabled={submitMessage.isPending}
        error={submitMessage.error?.message}
        autoFocus
      />
    </div>
  );
}
