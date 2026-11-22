import type { Run } from '@app/shared';
import { formatWhen, fromNow } from '../../lib/time.ts';

const tone = {
  neutral: 'bg-gray-100 text-gray-600',
  active: 'bg-blue-50 text-blue-700',
  scheduled: 'bg-amber-50 text-amber-800',
  failed: 'bg-red-50 text-red-700',
} as const;

// The one place run statuses map to what the user sees.
function describe(run: Run): { label: string; tone: keyof typeof tone; spinner: boolean } | null {
  const scheduled = run.trigger === 'schedule';
  switch (run.status) {
    case 'queued':
      return { label: 'Thinking…', tone: 'neutral', spinner: true };
    case 'running':
      return {
        label: scheduled ? 'Running scheduled task…' : 'Working on it…',
        tone: 'active',
        spinner: true,
      };
    case 'scheduled':
      return {
        label: `⏰ Scheduled for ${formatWhen(run.runAt)} (${fromNow(run.runAt)})`,
        tone: 'scheduled',
        spinner: false,
      };
    case 'failed':
      return {
        label: scheduled ? 'Scheduled task failed' : 'Failed',
        tone: 'failed',
        spinner: false,
      };
    case 'succeeded':
      // A succeeded run is shown by its answer; a scheduled one keeps a label saying what ran.
      return scheduled
        ? {
            label: `⏰ Scheduled task · ran ${formatWhen(run.startedAt ?? run.runAt)}`,
            tone: 'neutral',
            spinner: false,
          }
        : null;
  }
}

export function RunCard({ run }: { run: Run }) {
  const view = describe(run);
  if (!view) return null;

  return (
    <div role="status" className={`max-w-xl rounded-lg px-4 py-3 text-sm ${tone[view.tone]}`}>
      <div className="flex items-center gap-2 font-medium">
        {view.spinner && (
          <span
            aria-hidden="true"
            className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        )}
        {view.label}
      </div>
      {run.prompt && <p className="mt-1">{run.prompt}</p>}
      {run.status === 'failed' && run.errorMessage && <p className="mt-1">{run.errorMessage}</p>}
    </div>
  );
}
