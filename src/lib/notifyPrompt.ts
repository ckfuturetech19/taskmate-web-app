/** Rules for when the calendar asks for browser notifications. Kept apart from the component so they can be tested. */

export const NOTIFY_DISMISSED_KEY = 'taskmate.notify.dismissed';
export const NOTIFY_LATER_KEY = 'taskmate.notify.laterUntil';
/** "Ask me later" hides the prompt for this many days. */
export const NOTIFY_LATER_DAYS = 7;

export interface NotifyEnv {
  /** Whether the browser has the Notification API at all. */
  supported: boolean;
  /** The browser's current answer; null when the API is missing. */
  permission: NotificationPermission | null;
  storage: Pick<Storage, 'getItem'>;
}

/**
 * The prompt is due only when the browser has not answered yet (permission "default"),
 * the user has not dismissed it, and any "ask me later" window has passed.
 */
export function notifyPromptDue(env: NotifyEnv, now: number): boolean {
  if (!env.supported || env.permission !== 'default') return false;
  if (env.storage.getItem(NOTIFY_DISMISSED_KEY) === '1') return false;
  return now >= Number(env.storage.getItem(NOTIFY_LATER_KEY) ?? 0);
}

/** Reads the live browser state. Any failure counts as "not due". */
export function currentNotifyEnv(): NotifyEnv {
  try {
    const supported = typeof window !== 'undefined' && 'Notification' in window;
    return {
      supported,
      permission: supported ? Notification.permission : null,
      storage: window.localStorage,
    };
  } catch {
    return { supported: false, permission: null, storage: { getItem: () => null } };
  }
}
