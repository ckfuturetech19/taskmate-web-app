import { ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import logo from '@/assets/marketing/logo-96.webp';
import devicesDark from '@/assets/marketing/devices-dark.webp';
import devicesLight from '@/assets/marketing/devices-light.webp';

/**
 * Authentication layout: focused form column + (desktop only) a real product panel.
 * Shares the marketing design language (colour, type, radius) but is deliberately NOT the marketing layout:
 * no site navigation, no footer sections, nothing competing with the form.
 */
const PRODUCT_POINTS = [
  'Reminders that arrive when you chose',
  'Repeating tasks that come back on schedule',
  'Shared lists for family and teams',
];

const AuthShell = ({ children }: { children: ReactNode }) => {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="mk grid min-h-[100dvh] bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Form column */}
      <div className="flex min-h-[100dvh] flex-col px-5 py-5 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5" aria-label="TaskMate AI home">
            <img src={logo} alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
            <span className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">TaskMate AI</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="mk-press flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
        </header>

        <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">{children}</main>

        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] text-slate-500 dark:text-slate-400">
          <Link to="/" className="hover:text-slate-900 dark:hover:text-white">
            ← Back to taskmateapp.site
          </Link>
          <span className="flex gap-5">
            <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white">Privacy</Link>
            <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white">Terms</Link>
          </span>
        </footer>
      </div>

      {/* Product panel: real screenshots, desktop only */}
      <aside className="relative hidden overflow-hidden border-l border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0d0d14] lg:flex lg:flex-col lg:justify-center lg:px-12 xl:px-16" aria-label="About TaskMate">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(139,101,200,0.14),transparent)]" />
        <div className="relative">
          <h2 className="font-display text-balance text-3xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-white xl:text-[2.2rem]">
            Say it once.<br />
            <span className="text-[#7a54b8] dark:text-[#b79cff]">TaskMate remembers.</span>
          </h2>
          <ul className="mt-6 space-y-2.5">
            {PRODUCT_POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3 text-[15px] text-slate-600 dark:text-slate-400">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#4ABFB8]" aria-hidden="true" /> {p}
              </li>
            ))}
          </ul>
          <figure className="mt-10">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0a0a0f]">
              <div className="aspect-[1476/773] w-full">
                {mounted && (
                  <img
                    src={theme === 'dark' ? devicesDark : devicesLight}
                    alt="TaskMate task list on the web app and on the Android app"
                    width={1476}
                    height={773}
                    decoding="async"
                    className="block h-auto w-full"
                  />
                )}
              </div>
            </div>
            <figcaption className="mt-3 text-[13px] text-slate-500 dark:text-slate-400">The web app and the Android app, one account.</figcaption>
          </figure>
        </div>
      </aside>
    </div>
  );
};

export default AuthShell;
