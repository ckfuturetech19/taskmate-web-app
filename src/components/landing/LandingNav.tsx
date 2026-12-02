import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Sun, Moon } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import logo from '@/assets/marketing/logo-96.webp';
import { btnPrimary } from './primitives';
import { prefetchApp } from '@/lib/prefetch';

const NAV = [
  { label: 'Features', href: '/#features' },
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Pricing', href: '/#pricing' },
  { label: 'FAQ', href: '/#faq' },
];

const LandingNav = () => {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /**
   * Mobile menu links: close the menu first, then scroll. A native hash jump while the menu is
   * collapsing gets cancelled by the layout change, so on phones the page would not move.
   * On other pages (not "/") fall back to normal navigation to the landing section.
   */
  const goTo = (e: ReactMouseEvent<HTMLAnchorElement>, href: string) => {
    setOpen(false);
    if (pathname !== '/') return;
    e.preventDefault();
    const id = href.split('#')[1];
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', href);
    }, 260);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header
      className={`mk mk-nav fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${
        scrolled || open
          ? 'border-b border-slate-200 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-[#0a0a0f]/90'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="TaskMate AI home">
          <img src={logo} alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
          <span className="whitespace-nowrap font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">TaskMate AI</span>
        </Link>

        <ul className="hidden items-center gap-8 md:flex">
          {NAV.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1 min-[400px]:gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="mk-press flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <Link to="/auth" onPointerEnter={prefetchApp} onFocus={prefetchApp} className="hidden px-2 text-sm font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white md:inline">
            Sign in
          </Link>
          <Link to="/auth" onPointerEnter={prefetchApp} onFocus={prefetchApp} onTouchStart={prefetchApp} className={`${btnPrimary} whitespace-nowrap !px-4 !py-2 text-[13px] sm:!px-5`}>
            <span className="min-[400px]:hidden">Start</span>
            <span className="hidden min-[400px]:inline">Get started</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="mk-press flex h-9 w-9 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 md:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Always mounted so it can animate; hidden from keyboard + screen readers while closed. */}
      <div
        id="mobile-menu"
        aria-hidden={!open}
        className={`grid transition-[grid-template-rows] duration-200 ease-out md:hidden ${open ? 'grid-rows-[1fr] border-t border-slate-200 dark:border-white/10' : 'grid-rows-[0fr]'}`}
      >
        <div className="overflow-hidden">
          <ul className="mx-auto max-w-6xl px-5 py-3 sm:px-6">
            {NAV.map((l) => (
              <li key={l.href}>
                <a href={l.href} tabIndex={open ? 0 : -1} onClick={(e) => goTo(e, l.href)} className="block rounded-lg px-2 py-3 text-base font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5">
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link to="/auth" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} onPointerEnter={prefetchApp} className="block rounded-lg px-2 py-3 text-base font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5">
                Sign in
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
};

export default LandingNav;
