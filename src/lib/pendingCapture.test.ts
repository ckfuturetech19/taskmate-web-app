// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
const mk = () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
(globalThis as unknown as { localStorage: unknown }).localStorage = mk();
(globalThis as unknown as { sessionStorage: unknown }).sessionStorage = mk();
const { savePendingCapture, readPendingCapture, clearPendingCapture } = await import('./pendingCapture');

describe('pending capture', () => {
  beforeEach(() => store.clear());
  it('round-trips and clears', () => {
    savePendingCapture('  Pay rent friday ', 1000);
    expect(readPendingCapture(2000)).toEqual({ text: 'Pay rent friday', savedAt: 1000 });
    clearPendingCapture();
    expect(readPendingCapture(2000)).toBeNull();
  });
  it('expires after 3 days', () => {
    savePendingCapture('x y', 0);
    expect(readPendingCapture(3 * 24 * 3600 * 1000 + 1)).toBeNull();
  });
  it('reads the older plain-text value', () => {
    store.set('taskmate_pending_capture', 'Buy milk tomorrow');
    expect(readPendingCapture(5)?.text).toBe('Buy milk tomorrow');
  });
});
