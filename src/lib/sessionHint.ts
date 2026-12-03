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

const SIGNED_OUT_KEY = 'taskmate_signed_out';

/** Set when the user signs out on purpose, so sign-in lands quietly instead of saying "sign in to continue". */
export const markSignedOut = (): void => {
  try {
    sessionStorage.setItem(SIGNED_OUT_KEY, '1');
  } catch {
    /* storage unavailable */
  }
};

export const peekSignedOut = (): boolean => {
  try {
    return sessionStorage.getItem(SIGNED_OUT_KEY) === '1';
  } catch {
    return false;
  }
};

/** Reads and clears the flag. Called once by the sign-in page. */
export const takeSignedOut = (): boolean => {
  const value = peekSignedOut();
  try {
    sessionStorage.removeItem(SIGNED_OUT_KEY);
  } catch {
    /* storage unavailable */
  }
  return value;
};

const WELCOME_KEY = 'taskmate_welcome';

/**
 * Set when onboarding finishes, so the dashboard shows its welcome once. It is kept in session storage
 * because the redirect that follows finishing can drop the route state.
 */
export const markWelcome = (): void => {
  try {
    sessionStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* storage unavailable */
  }
};

export const peekWelcome = (): boolean => {
  try {
    return sessionStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
};

export const clearWelcome = (): void => {
  try {
    sessionStorage.removeItem(WELCOME_KEY);
  } catch {
    /* storage unavailable */
  }
};
