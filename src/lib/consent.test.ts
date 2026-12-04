// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
let failWrites = false;
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (failWrites) throw new Error('storage disabled');
    store.set(k, v);
  },
  removeItem: (k: string) => void store.delete(k),
};
const { readConsent, saveConsent, analyticsAllowed, CONSENT_KEY, CONSENT_VERSION } = await import('./consent');

describe('cookie choice', () => {
  beforeEach(() => {
    store.clear();
    failWrites = false;
  });

  it('is undecided, with analytics off, until the visitor answers', () => {
    expect(readConsent()).toEqual({ decided: false, analytics: false });
    expect(analyticsAllowed()).toBe(false);
  });

  it('keeps an accepted choice and turns analytics on', () => {
    saveConsent(true);
    expect(readConsent()).toEqual({ decided: true, analytics: true });
    expect(analyticsAllowed()).toBe(true);
    expect(JSON.parse(store.get(CONSENT_KEY) ?? '{}').v).toBe(CONSENT_VERSION);
  });

  it('keeps a rejection, so analytics stays off', () => {
    saveConsent(false);
    expect(readConsent()).toEqual({ decided: true, analytics: false });
    expect(analyticsAllowed()).toBe(false);
  });

  it('asks again when the stored choice is from an older version', () => {
    store.set(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION - 1, analytics: true }));
    expect(readConsent()).toEqual({ decided: false, analytics: false });
  });

  it('ignores a damaged value rather than failing', () => {
    store.set(CONSENT_KEY, '{not json');
    expect(readConsent()).toEqual({ decided: false, analytics: false });
  });

  it('still remembers the choice for this page when storage refuses to save', () => {
    failWrites = true;
    saveConsent(true);
    expect(analyticsAllowed()).toBe(true);
    saveConsent(false);
    expect(analyticsAllowed()).toBe(false);
    failWrites = false;
  });
});
