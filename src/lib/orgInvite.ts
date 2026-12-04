/**
 * The invitation link of an organization (Priority 3). The email link carries the token in its fragment
 * (`/orgs/invite#token=...`): a fragment is never sent to a server, so it stays out of web server logs.
 */

/** Where the token waits in this browser tab until the person can accept it (for example after signing in). */
export const INVITE_TOKEN_KEY = 'taskmate.orgInviteToken';

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** The invitation token in a link's fragment, or null when the fragment carries no valid token. */
export function inviteTokenFromHash(hash: string): string | null {
  const match = /(?:^#|&)token=([^&]*)/.exec(hash);
  if (!match) return null;
  let token: string;
  try {
    token = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return TOKEN_SHAPE.test(token) ? token : null;
}
