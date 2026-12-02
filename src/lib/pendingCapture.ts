/**
 * Tasks typed into the landing-page demo are kept on this device until the visitor has an account,
 * so their first screen can offer to add them. Plain text only, expires after 3 days.
 */
const KEY = 'taskmate_pending_capture';
const MAX_AGE_MS = 3 * 24 * 3600 * 1000;

export interface PendingCapture { text: string; savedAt: number }

export function savePendingCapture(text: string, now: number = Date.now()): void {
  try { localStorage.setItem(KEY, JSON.stringify({ text: text.trim().slice(0, 600), savedAt: now })); } catch { /* storage unavailable */ }
}

export function clearPendingCapture(): void {
  try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function readPendingCapture(now: number = Date.now()): PendingCapture | null {
  try {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY); // sessionStorage: written by earlier visits
    if (!raw) return null;
    const v = raw.trim().startsWith('{') ? JSON.parse(raw) : { text: raw, savedAt: now };
    if (typeof v.text !== 'string' || !v.text.trim() || typeof v.savedAt !== 'number' || now - v.savedAt > MAX_AGE_MS) {
      clearPendingCapture();
      return null;
    }
    return { text: v.text, savedAt: v.savedAt };
  } catch {
    return null;
  }
}
