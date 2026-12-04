import { useState, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { acceptLegalTerms } from '@/data/accountRepo';
import { PRIVACY_VERSION, TERMS_VERSION, acceptanceIsCurrent } from '@/lib/legalVersions';
import { btnPrimary, btnSecondary } from '@/components/app/kit';

/**
 * Signed-in people must accept the current Terms and Privacy Policy, and confirm their age, before they use the app. Until
 * they do, nothing inside the app is mounted, so no data is read or shown. The acceptance is recorded by the server.
 */
export default function LegalGate({ children }: { children: ReactNode }) {
  const { user, profileReady, patchUser, signOut } = useAuth();
  const [readAccepted, setReadAccepted] = useState(false);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Only a known record decides. While the profile is loading, or could not be read, the app is not blocked.
  if (!user || !profileReady || user.legal === undefined || acceptanceIsCurrent(user.legal)) return <>{children}</>;

  const updated = Boolean(user.legal);

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await acceptLegalTerms({ termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, adult: true });
      patchUser({ legal: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not record your acceptance. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-gate-title"
        className="w-full max-w-lg space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-white/10 dark:bg-[#15151d]"
      >
        <div className="space-y-2">
          <h1 id="legal-gate-title" className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            {updated ? 'We have updated our terms' : 'Accept our terms to continue'}
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Please read our current{' '}
            <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Terms of Service</a>
            {' '}and{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Privacy Policy</a>
            {' '}before you continue. We keep a record of the versions you accept, the time, and your confirmation of age.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={readAccepted} onChange={(e) => setReadAccepted(e.target.checked)} className="mt-1" />
            <span>I have read and accept the Terms of Service and the Privacy Policy.</span>
          </label>
          <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1" />
            <span>I am 18 or older, or a parent or guardian agrees to my use of TaskMate.</span>
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={() => void signOut()} disabled={busy} className={btnSecondary}>Sign out</button>
          <button type="button" onClick={accept} disabled={busy || !readAccepted || !adult} className={btnPrimary}>
            {busy ? 'Saving…' : 'Accept and continue'}
          </button>
        </div>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">If you do not accept, you can sign out at any time.</p>
      </section>
    </div>
  );
}
