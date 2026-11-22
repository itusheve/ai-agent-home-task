// The one place timestamps are formatted for display, in the browser's own time zone.

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const isToday = (date: Date) => date.toDateString() === new Date().toDateString();

/** "14:05" today, otherwise "Nov 23, 2026, 14:05". */
export function formatWhen(iso: string): string {
  const date = new Date(iso);
  return isToday(date) ? timeFormat.format(date) : dateTimeFormat.format(date);
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

/** "in 2 minutes", "in 30 seconds", "now". */
export function fromNow(iso: string): string {
  const seconds = Math.round((Date.parse(iso) - Date.now()) / 1000);
  if (seconds <= 0) return 'now';
  if (seconds < 60) return relative.format(seconds, 'second');
  if (seconds < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (seconds < 86_400) return relative.format(Math.round(seconds / 3600), 'hour');
  return relative.format(Math.round(seconds / 86_400), 'day');
}
