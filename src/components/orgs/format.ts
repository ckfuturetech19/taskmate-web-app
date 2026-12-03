/** Plain display helpers for the organization pages. No components here, so they can be shared freely. */

/** Two-letter initials for an avatar circle. */
export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

/** Turns a Firestore or repository error into a sentence a person can act on. */
export function friendly(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === 'permission-denied' || /insufficient permissions|permission-denied/i.test(err?.message ?? '')) {
    return 'You do not have permission to do that. Ask an owner or admin if you think you should.';
  }
  if (err?.code === 'unavailable') return 'You appear to be offline. Your change will be retried when you reconnect.';
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Try again.';
}

/** Shows a short date (YYYY-MM-DD in the local calendar) or instant. */
export function shortDate(value: string | null | undefined): string {
  if (!value) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export const dateTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};
