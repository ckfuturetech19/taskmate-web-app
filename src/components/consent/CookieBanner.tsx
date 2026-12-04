import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { onCookieSettingsRequested, readConsent, saveConsent } from '@/lib/consent';

const choiceBtn =
  'rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-white/20 dark:text-white dark:hover:bg-white/10';

/**
 * Asks once, at the bottom of the page, whether analytics may run. "Accept analytics" and "Reject non-essential" have the
 * same weight on purpose. Essential storage is used either way. Shown again from the footer's Cookie settings link.
 */
const CookieBanner = () => {
  const [open, setOpen] = useState(() => !readConsent().decided);

  useEffect(() => onCookieSettingsRequested(() => setOpen(true)), []);

  if (!open) return null;
  const current = readConsent();

  const answer = (analytics: boolean) => {
    saveConsent(analytics);
    setOpen(false);
  };

  return (
    <section
      aria-label="Cookie choices"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-slate-200 bg-white/95 px-5 py-4 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur dark:border-white/10 dark:bg-[#0d0d14]/95 sm:px-6"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          We use essential cookies and storage to keep you signed in and remember your settings. With your permission we
          also use Firebase Analytics to learn which pages help people. Analytics is currently{' '}
          <strong className="font-semibold text-slate-900 dark:text-white">{current.decided && current.analytics ? 'on' : 'off'}</strong>.
          See our <Link to="/cookies" className="underline underline-offset-2">Cookie Policy</Link> and{' '}
          <Link to="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
        </p>
        <div className="flex shrink-0 gap-3">
          <button type="button" onClick={() => answer(false)} className={choiceBtn}>
            Reject non-essential
          </button>
          <button type="button" onClick={() => answer(true)} className={choiceBtn}>
            Accept analytics
          </button>
        </div>
      </div>
    </section>
  );
};

export default CookieBanner;
