import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Panel, btnPrimary, btnSecondary } from '@/components/app/kit';
import { useAuth } from '@/contexts/AuthContext';
import { acceptInviteByToken } from '@/data/orgsRepo';
import { auth } from '@/lib/firebase';
import { INVITE_TOKEN_KEY, inviteTokenFromHash } from '@/lib/orgInvite';

/** One request per token, even when React runs an effect twice: a second accept would only say "already answered". */
const joins = new Map<string, Promise<{ orgId: string; alreadyMember: boolean }>>();
function joinOnce(token: string) {
  let pending = joins.get(token);
  if (!pending) {
    pending = acceptInviteByToken(token);
    joins.set(token, pending);
    pending.catch(() => joins.delete(token));
  }
  return pending;
}

type Step =
  | { kind: 'checking' }
  | { kind: 'no_link' }
  | { kind: 'signed_out' }
  | { kind: 'unverified' }
  | { kind: 'joining' }
  | { kind: 'error'; message: string };

/**
 * Accepts an organization invitation from its email link. The token leaves the address bar at once and waits in this
 * tab's session storage, so a person who must sign in first can come back to it (see OrgsHome).
 */
export default function AcceptInvitePage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [token] = useState<string | null>(() => {
    const fromLink = inviteTokenFromHash(window.location.hash);
    if (fromLink) {
      sessionStorage.setItem(INVITE_TOKEN_KEY, fromLink);
      window.history.replaceState(null, '', window.location.pathname);
      return fromLink;
    }
    return sessionStorage.getItem(INVITE_TOKEN_KEY);
  });
  const [step, setStep] = useState<Step>({ kind: 'checking' });

  useEffect(() => {
    if (loading) return;
    if (!token) {
      setStep({ kind: 'no_link' });
      return;
    }
    if (!user) {
      setStep({ kind: 'signed_out' });
      return;
    }
    if (!auth.currentUser?.emailVerified) {
      setStep({ kind: 'unverified' });
      return;
    }
    let live = true;
    setStep({ kind: 'joining' });
    joinOnce(token)
      .then(({ orgId }) => {
        sessionStorage.removeItem(INVITE_TOKEN_KEY);
        navigate(`/orgs/${orgId}`, { replace: true });
      })
      .catch((err: unknown) => {
        if (!live) return;
        const message = err instanceof Error && err.message ? err.message : 'This invitation could not be accepted. Try again.';
        setStep({ kind: 'error', message });
      });
    return () => { live = false; };
  }, [loading, token, user, navigate]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <Panel>
        <div className="space-y-4 p-5">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Organization invitation</h1>
          {step.kind === 'checking' || step.kind === 'joining' ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">{step.kind === 'joining' ? 'Joining the organization…' : 'Checking your invitation…'}</p>
          ) : null}
          {step.kind === 'no_link' && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">This invitation link is not valid. Ask for a new one.</p>
          )}
          {step.kind === 'signed_out' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">Sign in with the email address the invitation was sent to. Your invitation is kept for this tab.</p>
              <Link to="/auth" className={btnPrimary}>Sign in</Link>
            </div>
          )}
          {step.kind === 'unverified' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">Verify your email address first. Open Organizations to send the verification email, then open this link again.</p>
              <Link to="/orgs" className={btnSecondary}>Open Organizations</Link>
            </div>
          )}
          {step.kind === 'error' && (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">{step.message}</p>
              <Link to="/orgs" className={btnSecondary}>Open Organizations</Link>
            </div>
          )}
        </div>
      </Panel>
    </main>
  );
}
