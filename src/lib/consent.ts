/**
 * The visitor's cookie choice. Essential storage (signing in, the theme, the workspace you picked) needs no consent and is
 * not affected by this. Analytics (Firebase Analytics on the public pages and in the app) runs only after the visitor accepts.
 *
 * The choice is kept on this device, in localStorage, under taskmate_consent. Nothing here sends data anywhere.
 * Dependency-free on purpose: the public pages load this file without any Firebase code.
 */

export const CONSENT_KEY = 'taskmate_consent';
/** Bump when the set of cookies or the purposes change, so everyone is asked again. */
export const CONSENT_VERSION = 1;

const CHANGED_EVENT = 'taskmate:consent-changed';
const SETTINGS_EVENT = 'taskmate:open-cookie-settings';

export interface ConsentChoice {
  /** False until the visitor answers, and again after the stored choice is from an older version. */
  decided: boolean;
  /** Whether analytics may run. Off by default. */
  analytics: boolean;
}

const UNDECIDED: ConsentChoice = { decided: false, analytics: false };

/** Used only when localStorage refuses to save (private browsing, storage disabled): the choice then lasts for this page. */
let memoryChoice: ConsentChoice | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readConsent(): ConsentChoice {
  if (memoryChoice) return memoryChoice;
  try {
    const raw = storage()?.getItem(CONSENT_KEY);
    if (!raw) return UNDECIDED;
    const parsed = JSON.parse(raw) as { v?: unknown; analytics?: unknown };
    if (parsed.v !== CONSENT_VERSION || typeof parsed.analytics !== 'boolean') return UNDECIDED;
    return { decided: true, analytics: parsed.analytics };
  } catch {
    return UNDECIDED;
  }
}

export function saveConsent(analytics: boolean): ConsentChoice {
  const choice: ConsentChoice = { decided: true, analytics };
  try {
    storage()?.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, analytics, at: new Date().toISOString() }));
    memoryChoice = null;
  } catch {
    memoryChoice = choice;
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<ConsentChoice>(CHANGED_EVENT, { detail: choice }));
  return choice;
}

export const analyticsAllowed = (): boolean => readConsent().analytics;

/** Runs the listener whenever the visitor answers or changes the choice. Returns a function that stops listening. */
export function onConsentChange(listener: (choice: ConsentChoice) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => listener((event as CustomEvent<ConsentChoice>).detail ?? readConsent());
  window.addEventListener(CHANGED_EVENT, handler);
  return () => window.removeEventListener(CHANGED_EVENT, handler);
}

/** Opens the cookie choices again, from the footer's Cookie settings link. */
export function openCookieSettings(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SETTINGS_EVENT));
}

export function onCookieSettingsRequested(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(SETTINGS_EVENT, listener);
  return () => window.removeEventListener(SETTINGS_EVENT, listener);
}
