import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { orgProActive } from '@/lib/orgBilling';
import { FREE_SEAT_LIMIT } from '@/lib/orgLimits';
import { cn } from '@/lib/utils';
import { useOrg } from './orgContext';

/** Whether this organization is on Org Pro right now. The server enforces it; this only shapes the screen. */
export function useOrgPro(): boolean {
  const { org } = useOrg();
  return orgProActive(org.plan, org.planExpiresAt ? new Date(org.planExpiresAt) : null, new Date());
}

/** The plan and how many people the organization has, shown in the organization's header. */
export function SeatMeter({ count, pro }: { count: number; pro: boolean }) {
  const full = !pro && count >= FREE_SEAT_LIMIT;
  return (
    <span
      title={pro ? 'Org Pro: no limit on people.' : `Free plan: up to ${FREE_SEAT_LIMIT} people, including the owner. Org Pro removes the limit.`}
      className={cn(
        'hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium sm:inline-flex',
        full ? 'border-amber-300 text-amber-800 dark:border-amber-400/40 dark:text-amber-300' : 'border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300',
      )}
    >
      <span className={cn('font-semibold', pro ? 'text-[#5b3a94] dark:text-[#c4a6ee]' : '')}>{pro ? 'Org Pro' : 'Free'}</span>
      <span aria-hidden="true">·</span>
      {pro ? `${count} people` : `${count} of ${FREE_SEAT_LIMIT} people`}
    </span>
  );
}

/** Says, on a page, that adding records here needs Org Pro. Shows nothing on Org Pro. */
export function ProOnlyNote({ feature }: { feature: string }) {
  const { orgId, manage } = useOrg();
  const pro = useOrgPro();
  if (pro) return null;
  return (
    <div role="note" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
      <LockKeyhole className="h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <span className="font-medium">{feature}</span> needs Org Pro to add new records. What is already here stays visible.
      </p>
      {manage && (
        <Link to={`/orgs/${orgId}/settings`} className="text-sm font-medium underline underline-offset-2">
          Org Pro settings
        </Link>
      )}
    </div>
  );
}

/** A page that needs Org Pro for new records: the note sits above the page. */
export function WithProNote({ feature, children }: { feature: string; children: ReactNode }) {
  return (
    <div className="space-y-5">
      <ProOnlyNote feature={feature} />
      {children}
    </div>
  );
}
