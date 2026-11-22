import type { Run, RunStatus } from '@app/shared';

// The one place run statuses map to what the user sees.
const STATUS_UI: Record<Exclude<RunStatus, 'succeeded'>, { label: string; className: string }> = {
  queued: { label: 'Thinking…', className: 'bg-gray-100 text-gray-600' },
  running: { label: 'Working on it…', className: 'bg-blue-50 text-blue-700' },
  scheduled: { label: 'Scheduled', className: 'bg-amber-50 text-amber-800' },
  failed: { label: 'Failed', className: 'bg-red-50 text-red-700' },
};

export function RunCard({ run }: { run: Run }) {
  if (run.status === 'succeeded') return null;
  const ui = STATUS_UI[run.status];
  const isActive = run.status === 'queued' || run.status === 'running';

  return (
    <div role="status" className={`max-w-xl rounded-lg px-4 py-3 text-sm ${ui.className}`}>
      <div className="flex items-center gap-2 font-medium">
        {isActive && (
          <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        {ui.label}
      </div>
      {run.prompt && <p className="mt-1">{run.prompt}</p>}
      {run.status === 'failed' && run.errorMessage && <p className="mt-1">{run.errorMessage}</p>}
    </div>
  );
}
