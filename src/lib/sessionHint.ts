/**
 * Tiny, synchronous "a user was signed in on this browser" marker.
 * Lets public pages skip loading Firebase entirely for anonymous visitors, while returning
 * signed-in users are still redirected to their dashboard. Set/cleared by AuthContext.
 */
const KEY = 'taskmate_session_hint';

export const setSessionHint = (on: boolean) => {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
};

export const hasSessionHint = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
