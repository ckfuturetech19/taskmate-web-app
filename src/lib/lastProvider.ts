/** Remembers which sign-in method this browser used last, so the sign-in page can name it. Kept across sign-out. */
export type SignInProvider = 'google' | 'password';

const KEY = 'taskmate_last_provider';

export const rememberProvider = (provider: SignInProvider): void => {
  try {
    localStorage.setItem(KEY, provider);
  } catch {
    /* storage unavailable: the hint is simply not shown */
  }
};

export const getLastProvider = (): SignInProvider | null => {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'google' || value === 'password' ? value : null;
  } catch {
    return null;
  }
};

/** The words used in the hint, e.g. "You used Google last time." */
export const lastProviderLabel = (provider: SignInProvider): string =>
  provider === 'google' ? 'Google' : 'your email and password';
