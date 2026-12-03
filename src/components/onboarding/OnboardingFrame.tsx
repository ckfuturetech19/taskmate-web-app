import { ReactNode, useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import logo from '@/assets/marketing/logo-96.webp';

interface OnboardingFrameProps {
  title: string;
  helper?: ReactNode;
  /** 0-100. The bar animates to this value on the top edge. */
  progress: number;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** The product mock on the right (from 900px wide). */
  aside: ReactNode;
}

/**
 * The frame every onboarding step shares: progress bar on the top edge, logo, one question with one helper line,
 * the answer controls, and a product mock on the right. Focus moves to the question when the step changes.
 */
const OnboardingFrame = ({ title, helper, progress, onBack, children, footer, aside }: OnboardingFrameProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [title]);

  // Each step names itself in the browser tab; the previous title comes back when the step unmounts.
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | TaskMate`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="mk min-h-[100dvh] bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="fixed inset-x-0 top-0 z-50 h-1 bg-slate-200 dark:bg-white/10"
      >
        <div className="tm-onb-progress h-full bg-[#8B65C8]" style={{ width: `${progress}%` }} />
        <style>{'.tm-onb-progress{transition:width 250ms cubic-bezier(0,0,.2,1)}@media (prefers-reduced-motion:reduce){.tm-onb-progress{transition:none}}'}</style>
      </div>

      <div className="flex min-h-[100dvh] flex-col px-5 pb-8 pt-7 sm:px-10 min-[900px]:px-14">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
            <span className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">TaskMate AI</span>
          </div>
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="mk-press inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
            </button>
          ) : null}
        </header>

        <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center py-10">
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-balance text-[1.9rem] font-semibold leading-tight tracking-tight text-slate-900 outline-none dark:text-white">
            {title}
          </h1>
          {helper ? <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{helper}</p> : null}
          <div className="mt-7">{children}</div>
          {footer ? <div className="mt-8">{footer}</div> : null}
        </main>
      </div>

      <aside className="relative hidden overflow-hidden border-l border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0d0d14] min-[900px]:flex min-[900px]:flex-col min-[900px]:justify-center min-[900px]:px-10 xl:px-16" aria-hidden="true">
        <div className="relative">{aside}</div>
      </aside>
    </div>
  );
};

export default OnboardingFrame;
