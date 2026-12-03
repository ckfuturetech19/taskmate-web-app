import { describe, expect, it } from 'vitest';
import { NOTIFY_DISMISSED_KEY, NOTIFY_LATER_KEY, notifyPromptDue, type NotifyEnv } from './notifyPrompt';

const storageWith = (values: Record<string, string> = {}): NotifyEnv['storage'] => ({
  getItem: (k: string) => values[k] ?? null,
});

const env = (over: Partial<NotifyEnv> = {}): NotifyEnv => ({
  supported: true,
  permission: 'default',
  storage: storageWith(),
  ...over,
});

const NOW = Date.UTC(2026, 11, 3);

describe('notifyPromptDue', () => {
  it('is due when the browser has not answered and nothing was dismissed', () => {
    expect(notifyPromptDue(env(), NOW)).toBe(true);
  });

  it('is never due when notifications are unsupported', () => {
    expect(notifyPromptDue(env({ supported: false, permission: null }), NOW)).toBe(false);
  });

  it('is never due once the browser has granted or denied permission', () => {
    expect(notifyPromptDue(env({ permission: 'granted' }), NOW)).toBe(false);
    expect(notifyPromptDue(env({ permission: 'denied' }), NOW)).toBe(false);
  });

  it('stays hidden after Dismiss', () => {
    expect(notifyPromptDue(env({ storage: storageWith({ [NOTIFY_DISMISSED_KEY]: '1' }) }), NOW)).toBe(false);
  });

  it('stays hidden until the "ask me later" time has passed', () => {
    const later = String(NOW + 86_400_000);
    expect(notifyPromptDue(env({ storage: storageWith({ [NOTIFY_LATER_KEY]: later }) }), NOW)).toBe(false);
    expect(notifyPromptDue(env({ storage: storageWith({ [NOTIFY_LATER_KEY]: later }) }), NOW + 2 * 86_400_000)).toBe(true);
  });
});
