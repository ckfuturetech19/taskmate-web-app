import type { ReactNode } from 'react';
import { WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Flat bordered surface. The only container style used across authenticated pages. */
export const Panel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <section className={cn('rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#12121a]', className)}>{children}</section>
);

export const PanelHeader = ({ title, action, className }: { title: string; action?: ReactNode; className?: string }) => (
  <div className={cn('flex h-12 items-center justify-between gap-3 border-b border-slate-200 px-4 dark:border-white/10', className)}>
    <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</h2>
    {action}
  </div>
);

export const EmptyState = ({ icon: Icon, title, body, action }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400">
      <Icon className="h-5 w-5" />
    </span>
    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">{body}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const SkeletonRows = ({ rows = 4, className }: { rows?: number; className?: string }) => (
  <div className={cn('space-y-px', className)} role="status" aria-label="Loading">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex h-[60px] items-center gap-3 px-4">
        <span className="h-5 w-5 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
        <span className="h-3.5 flex-1 animate-pulse rounded bg-slate-200 dark:bg-white/10" style={{ maxWidth: `${70 - i * 9}%` }} />
      </div>
    ))}
  </div>
);

export const OfflineNotice = () => (
  <p role="status" className="flex items-center gap-2 rounded-lg border border-amber-300/50 bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">
    <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
    You appear to be offline. Showing the last data TaskMate received; changes will sync when you reconnect.
  </p>
);

export const ErrorNotice = ({ title = 'Something went wrong', body, onRetry }: { title?: string; body: string; onRetry?: () => void }) => (
  <div role="alert" className="rounded-lg border border-red-300/60 bg-red-50 p-4 text-sm text-red-900 dark:border-red-400/25 dark:bg-red-400/10 dark:text-red-200">
    <p className="font-semibold">{title}</p>
    <p className="mt-1 opacity-90">{body}</p>
    {onRetry && (
      <button type="button" onClick={onRetry} className="mt-3 rounded-md border border-current px-3 py-1.5 text-[13px] font-medium">
        Try again
      </button>
    )}
  </div>
);

export const btnPrimary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#7a54b8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#6a47a6] disabled:opacity-50';
export const btnSecondary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-slate-100 dark:hover:bg-white/5';
export const inputCls =
  'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-100';

export const PRIORITY_STYLE: Record<string, string> = {
  high: 'bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300',
  medium: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300',
  low: 'bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300',
};

export const formatDue = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + (hasTime ? ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');
};
