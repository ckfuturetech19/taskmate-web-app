import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Panel, PanelHeader, btnSecondary } from '@/components/app/kit';
import { useAbsences } from '@/hooks/useOrgs';
import { absencesOn, monthGrid, shiftMonth } from '@/lib/orgLeave';
import { useOrg } from './orgContext';
import { Failed, LoadingRows } from './shared';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHOWN = 3;

/**
 * Who is away, day by day, for the month shown. Staff see dates and leave types here, never the reasons (those stay
 * with the request, for its person and whoever decides it).
 */
export default function LeaveCalendarPage() {
  const { orgId, memberName } = useOrg();
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 });
  const absences = useAbsences(orgId, String(cursor.year), true);

  if (absences.loading) return <LoadingRows rows={5} />;
  if (absences.error) return <Failed error={absences.error} />;

  const cells = monthGrid(cursor.year, cursor.month);
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const monthTitle = new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const go = (delta: number) => setCursor((c) => shiftMonth(c.year, c.month, delta));

  return (
    <Panel>
      <PanelHeader
        title={monthTitle}
        action={
          <div className="flex gap-2">
            <button type="button" aria-label="Previous month" onClick={() => go(-1)} className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <button type="button" aria-label="Next month" onClick={() => go(1)} className={btnSecondary}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        }
      />
      <div className="p-4">
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-[12px] dark:border-white/10 dark:bg-white/10" role="grid" aria-label={`Team calendar, ${monthTitle}`}>
          {WEEKDAYS.map((w) => (
            <div key={w} role="columnheader" className="bg-slate-50 px-2 py-1.5 text-center font-medium text-slate-500 dark:bg-[#12121a] dark:text-slate-400">{w}</div>
          ))}
          {cells.map((day, i) => {
            if (!day) return <div key={`blank-${i}`} className="min-h-[88px] bg-slate-50/60 dark:bg-white/[0.02]" />;
            const away = absencesOn(absences.data, day);
            const isToday = day === todayKey;
            return (
              <div key={day} role="gridcell" aria-label={`${day}, ${away.length} away`} className="min-h-[88px] bg-white p-1.5 dark:bg-[#12121a]">
                <p className={isToday ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#7a54b8] text-[11px] font-semibold text-white' : 'text-[12px] font-medium text-slate-600 dark:text-slate-300'}>
                  {Number(day.slice(8))}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {away.slice(0, SHOWN).map((a) => (
                    <li key={a.id} title={`${memberName(a.uid)} · ${a.typeName}`} className="truncate rounded bg-[#7a54b8]/10 px-1 py-0.5 text-[11px] text-[#5b3a94] dark:bg-[#7a54b8]/20 dark:text-[#c4a6ee]">
                      {memberName(a.uid)}
                    </li>
                  ))}
                  {away.length > SHOWN && <li className="px-1 text-[11px] text-slate-500 dark:text-slate-400">+{away.length - SHOWN} more</li>}
                </ul>
              </div>
            );
          })}
        </div>
        {absences.data.length === 0 && <p className="mt-3 text-[13px] text-slate-500 dark:text-slate-400">Nobody has approved leave this year yet.</p>}
      </div>
    </Panel>
  );
}
