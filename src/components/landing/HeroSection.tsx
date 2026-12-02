import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { ShieldCheck, Smartphone, Monitor, Globe } from 'lucide-react';
import devicesDark from '@/assets/marketing/devices-dark.webp';
import devicesLight from '@/assets/marketing/devices-light.webp';
import phoneDark from '@/assets/marketing/phone-dark.webp';
import phoneLight from '@/assets/marketing/phone-light.webp';
import HeroCapture from './HeroCapture';
import { Container, Reveal, btnPrimary, LINKS } from './primitives';
import { prefetchApp } from '@/lib/prefetch';

const HeroSection = () => {
  const { theme } = useTheme();
  const dark = theme === 'dark';
  // Theme-specific screenshots render after mount (the static first paint does not know the visitor's theme).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
  <section className="relative overflow-hidden pb-16 pt-28 sm:pt-32 lg:pb-24">
    {/* single soft light source, not a pattern */}
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(139,101,200,0.16),transparent)]" />

    <Container className="relative">
      <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-14">
        {/* Promise */}
        <div>
          <div>
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ABFB8]" />
              Free on Android, Web and Windows
            </p>
          </div>
          <div>
            <h1 className="font-display text-balance text-[2.6rem] font-semibold leading-[1.04] tracking-tight text-slate-900 dark:text-white sm:text-6xl lg:text-[4.25rem]">
              Say it once.
              <br />
              <span className="text-[#7a54b8] dark:text-[#b79cff]">TaskMate remembers.</span>
            </h1>
          </div>
          <div>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
              Bills, deadlines, family chores, medicines. Type or speak what is on your mind. TaskMate turns it into tasks
              with reminders, and keeps reminding you until it is done.
            </p>
          </div>
          <div>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/auth" onPointerEnter={prefetchApp} onFocus={prefetchApp} onTouchStart={prefetchApp} className={btnPrimary}>
                Get started free
              </Link>
              <a
                href="#how-it-works"
                className="mk-press inline-flex items-center justify-center rounded-full px-4 py-3 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                See how it works
              </a>
            </div>
            <p className="mt-5 flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#4ABFB8]" aria-hidden="true" />
              No credit card. Your tasks stay private. Delete your account any time.
            </p>
          </div>
          <div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[13px] font-medium text-slate-600 dark:text-slate-400">
              <li>
                <a href={LINKS.playStore} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 transition-colors hover:text-[#7a54b8] dark:hover:text-[#b79cff]">
                  <Smartphone className="h-4 w-4" aria-hidden="true" /> Android on Google Play
                </a>
              </li>
              <li>
                <Link to="/auth" onPointerEnter={prefetchApp} className="inline-flex items-center gap-2 transition-colors hover:text-[#7a54b8] dark:hover:text-[#b79cff]">
                  <Globe className="h-4 w-4" aria-hidden="true" /> Web app
                </Link>
              </li>
              <li>
                <a href={LINKS.windows} download className="inline-flex items-center gap-2 transition-colors hover:text-[#7a54b8] dark:hover:text-[#b79cff]">
                  <Monitor className="h-4 w-4" aria-hidden="true" /> Windows
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Live capture demo */}
        <div>
          <HeroCapture />
        </div>
      </div>

      {/* Real product, web + Android */}
      <Reveal className="mt-16 lg:mt-24">
        <figure>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0d0d14]">
            {/* Phones: just the Android screen, large enough to read. Larger screens: web app + Android together. */}
            <div className="flex justify-center sm:hidden">
              <div className="aspect-[394/748] w-full max-w-[300px]">
                {mounted && <img src={dark ? phoneDark : phoneLight} alt="TaskMate Android app showing tasks with dates, reminder times and priorities" width={394} height={748} loading="lazy" decoding="async" className="block h-auto w-full" />}
              </div>
            </div>
            <div className="hidden sm:block">
              <div className="aspect-[1476/773] w-full">
                {mounted && <img src={dark ? devicesDark : devicesLight} alt="TaskMate task list on the web app and on the Android app, showing tasks with dates, reminder times and priorities" width={1476} height={773} loading="lazy" decoding="async" className="block h-auto w-full" />}
              </div>
            </div>
          </div>
          <figcaption className="mt-3 text-center text-[13px] text-slate-500 dark:text-slate-400">
            <span className="sm:hidden">The TaskMate Android app.</span>
            <span className="hidden sm:inline">The same tasks and reminders on the web app and the Android app.</span>
          </figcaption>
        </figure>
      </Reveal>
    </Container>
  </section>
  );
};

export default HeroSection;
