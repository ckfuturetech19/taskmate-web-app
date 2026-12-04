import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { OrgPriority, OrgRole, OrgTaskStatus } from '@/data/orgsRepo';
import { PRIORITY_LABEL, ROLE_LABEL, STATUS_LABEL } from '@/lib/orgLogic';
import { ErrorNotice, SkeletonRows } from '@/components/app/kit';
import { friendly, initials } from './format';

export const label = 'text-[12px] font-medium text-slate-600 dark:text-slate-400';
export const select = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-[#0f0f16] dark:text-slate-100';
export const cardTitle = 'text-[15px] font-semibold text-slate-900 dark:text-white';

const ROLE_TONE: Record<OrgRole, string> = {
  owner: 'bg-[#7a54b8]/15 text-[#5b3a94] dark:text-[#c4a6ee]',
  admin: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300',
  hr: 'bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-300',
  manager: 'bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300',
  member: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  guest: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300',
};

export const RoleBadge = ({ role }: { role: OrgRole }) => (
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold', ROLE_TONE[role])}>{ROLE_LABEL[role]}</span>
);

const PRIORITY_TONE: Record<OrgPriority, string> = {
  urgent: 'bg-red-100 text-red-800 dark:bg-red-400/15 dark:text-red-300',
  high: 'bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300',
  medium: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300',
  low: 'bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300',
  none: 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400',
};

export const PriorityBadge = ({ priority }: { priority: OrgPriority }) => (
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium', PRIORITY_TONE[priority])}>{PRIORITY_LABEL[priority]}</span>
);

const STATUS_TONE: Record<OrgTaskStatus, string> = {
  todo: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  in_progress: 'bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-300',
  blocked: 'bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300',
};

export const StatusBadge = ({ status }: { status: OrgTaskStatus }) => (
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium', STATUS_TONE[status])}>{STATUS_LABEL[status]}</span>
);

export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden="true" className={cn('inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#7a54b8]/15 text-[11px] font-semibold text-[#5b3a94] dark:text-[#c4a6ee]', className)}>
    {initials(name)}
  </span>
);

export const LoadingRows = ({ rows = 4 }: { rows?: number }) => <SkeletonRows rows={rows} />;

export const Failed = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => (
  <ErrorNotice title="Could not load this" body={friendly(error)} onRetry={onRetry} />
);

export const Field = ({ id, text, children, hint }: { id: string; text: string; children: ReactNode; hint?: string }) => (
  <div className="space-y-1.5">
    <label htmlFor={id} className={label}>{text}</label>
    {children}
    {hint && <p className="text-[12px] text-slate-500 dark:text-slate-400">{hint}</p>}
  </div>
);

export const Stat = ({ label: text, value, tone }: { label: string; value: number | string; tone?: 'warn' | 'ok' }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#12121a]">
    <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">{text}</p>
    <p className={cn('mt-1 text-2xl font-semibold', tone === 'warn' ? 'text-red-600 dark:text-red-400' : tone === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>{value}</p>
  </div>
);

export const ProgressBar = ({ percent }: { percent: number }) => (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Progress">
    <div className="h-full rounded-full bg-[#7a54b8]" style={{ width: `${percent}%` }} />
  </div>
);
