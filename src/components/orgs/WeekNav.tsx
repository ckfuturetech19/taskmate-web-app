import { ChevronLeft, ChevronRight } from 'lucide-react';
import { btnSecondary } from '@/components/app/kit';
import { mondayOf, shiftWeek, weekDays } from '@/lib/orgPlan';
import { dayLabel } from '@/lib/orgTime';

/** Steps through weeks (Monday to Sunday). `weekStart` is the Monday, YYYY-MM-DD. */
export default function WeekNav({ weekStart, onChange }: { weekStart: string; onChange: (weekStart: string) => void }) {
  const days = weekDays(weekStart);
  const thisWeek = mondayOf(new Date());
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-label="Previous week" className={btnSecondary} onClick={() => onChange(shiftWeek(weekStart, -1))}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="min-w-[12rem] text-center text-sm font-medium text-slate-700 dark:text-slate-200">
        {dayLabel(days[0])} to {dayLabel(days[6])}
      </span>
      <button type="button" aria-label="Next week" className={btnSecondary} onClick={() => onChange(shiftWeek(weekStart, 1))}>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
      {weekStart !== thisWeek && (
        <button type="button" className={btnSecondary} onClick={() => onChange(thisWeek)}>This week</button>
      )}
    </div>
  );
}
