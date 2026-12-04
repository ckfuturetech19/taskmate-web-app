import { describe, expect, it } from 'vitest';
import { inviteTokenFromHash } from './orgInvite';

const TOKEN = 'A'.repeat(42) + '_';

describe('inviteTokenFromHash', () => {
  it('reads a valid token from the fragment of an invitation link', () => {
    expect(inviteTokenFromHash(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenFromHash(`#foo=1&token=${TOKEN}`)).toBe(TOKEN);
  });

  it('returns null when the fragment has no token, or a token of the wrong shape', () => {
    expect(inviteTokenFromHash('')).toBeNull();
    expect(inviteTokenFromHash('#')).toBeNull();
    expect(inviteTokenFromHash('#token=')).toBeNull();
    expect(inviteTokenFromHash('#token=short')).toBeNull();
    expect(inviteTokenFromHash(`#token=${TOKEN}/extra`)).toBeNull();
    expect(inviteTokenFromHash(`#mytoken=${TOKEN}`)).toBeNull();
  });

  it('a malformed percent-encoding is refused, not thrown', () => {
    expect(inviteTokenFromHash('#token=%E0%A4%A')).toBeNull();
  });
});
