/**
 * Guest addresses the user has invited before, offered as suggestions in the guest field. Kept on this
 * device only (localStorage), most recent first.
 */
const STORAGE_KEY = 'taskmate.calendar.guestContacts.v1';
const MAX_CONTACTS = 40;

export function recentGuestEmails(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberGuestEmail(email: string): void {
  const clean = email.trim().toLowerCase();
  if (!clean.includes('@')) return;
  const next = [clean, ...recentGuestEmails().filter((e) => e !== clean)].slice(0, MAX_CONTACTS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked. Suggestions are a convenience only.
  }
}
