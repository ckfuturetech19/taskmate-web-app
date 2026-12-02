import { ReactNode, useEffect, useRef, useState } from 'react';

/**
 * Marketing design primitives. See DESIGN-SYSTEM.md.
 *  - one container width, one section rhythm
 *  - one reveal animation (ease-out, 450 ms, 12 px) that respects prefers-reduced-motion
 *  - two button styles (solid violet, outline) so CTAs always look like CTAs
 */

export const Container = ({ children, className = '', narrow = false }: { children: ReactNode; className?: string; narrow?: boolean }) => (
  <div className={`mx-auto w-full px-5 sm:px-6 ${narrow ? 'max-w-3xl' : 'max-w-6xl'} ${className}`}>{children}</div>
);

/** Scroll reveal: CSS transition toggled by one IntersectionObserver (no animation library). */
export const Reveal = ({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -60px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`mk-reveal ${shown ? 'mk-reveal-in' : ''} ${className}`} style={shown && delay ? { transitionDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
};

export const Eyebrow = ({ children }: { children: ReactNode }) => (
  <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#6d48b8] dark:text-[#b79cff]">{children}</p>
);

export const SectionHead = ({
  eyebrow,
  title,
  lede,
  center = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  lede?: ReactNode;
  center?: boolean;
}) => (
  <div className={`mb-12 max-w-2xl sm:mb-14 ${center ? 'mx-auto text-center' : ''}`}>
    {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
    <h2 className="font-display text-balance text-3xl font-semibold leading-[1.12] tracking-tight text-slate-900 dark:text-white sm:text-4xl md:text-[2.75rem]">{title}</h2>
    {lede && <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">{lede}</p>}
  </div>
);

/** `alt` sections get a faint tint so the page reads as distinct chapters, not one long scroll. */
export const Section = ({ id, children, className = '', alt = false }: { id?: string; children: ReactNode; className?: string; alt?: boolean }) => (
  <section
    id={id}
    className={`py-16 sm:py-24 ${alt ? 'bg-slate-50 dark:bg-white/[0.025]' : ''} ${className}`}
  >
    {children}
  </section>
);

/** Class strings for buttons / links so every CTA is identical. */
export const btnPrimary =
  'mk-press inline-flex items-center justify-center gap-2 rounded-full bg-[#7a54b8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#6a47a6] disabled:cursor-not-allowed disabled:opacity-50';
export const btnOutline =
  'mk-press inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 bg-transparent px-6 py-3 text-sm font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:border-white/30 dark:hover:bg-white/5';

export const card = 'rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#12121a]';

/** Verified outbound links (kept in one place). */
export const LINKS = {
  playStore: 'https://play.google.com/store/apps/details?id=com.ckfuturetech.taskmate',
  // Stable link: taskmateapp.site redirects this to the current signed Windows installer (see netlify.toml)
  windows: '/download/windows',
  web: '/auth',
};
