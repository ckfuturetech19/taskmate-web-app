/** Day and clock labels for the organization pages, in the reader's language. Pure formatting; no state. */

/** A day as "Thu, 3 Dec". `day` is a local calendar day, YYYY-MM-DD. */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** A clock time as "09:05", or "" for none. `iso` is an ISO instant. */
export function clockTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
}
