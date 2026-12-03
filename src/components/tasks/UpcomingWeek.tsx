import { Plus } from 'lucide-react';
import { weekFrom } from '@/lib/upcomingWeek';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/task';

const SHOWN_PER_DAY = 3;

interface Props {
  /** The user's open tasks. The strip picks out the ones due in the next seven days. */
  tasks: Task[];
  /** Opens the task editor with that day as the due date. */
  onAdd: (day: Date) => void;
  onOpen: (task: Task) => void;
}

/** The next seven days side by side, each with the tasks due on it and an Add task button under it. */
const UpcomingWeek = ({ tasks, onAdd, onOpen }: Props) => {
  const week = weekFrom(tasks, new Date());

  return (
    <section
      aria-label="Next seven days"
      data-testid="upcoming-week"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-7 md:overflow-visible md:px-0"
    >
      {week.map(({ date, isToday, due }) => {
        const weekday = date.toLocaleDateString(undefined, { weekday: 'short' });
        const full = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
        return (
          <div
            key={date.toDateString()}
            className={cn(
              'flex min-h-[10rem] w-40 shrink-0 flex-col rounded-xl border p-3 md:w-auto md:min-w-0',
              isToday ? 'border-[#7a54b8]/40 bg-[#7a54b8]/5 dark:border-[#b79cff]/30 dark:bg-[#b79cff]/5' : 'border-slate-200 bg-white dark:border-white/10 dark:bg-[#12121a]',
            )}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className={cn('text-xs font-semibold uppercase tracking-wider', isToday ? 'text-[#6d48b8] dark:text-[#b79cff]' : 'text-slate-500 dark:text-slate-400')}>
                {isToday ? 'Today' : weekday}
              </span>
              <span className="text-[15px] font-semibold tabular-nums text-slate-900 dark:text-white">{date.getDate()}</span>
            </div>
            <ul className="mt-2 flex-1 space-y-0.5">
              {due.slice(0, SHOWN_PER_DAY).map((t) => (
                <li key={t.id ?? t.title}>
                  <button
                    type="button"
                    onClick={() => onOpen(t)}
                    className="block w-full truncate rounded px-1.5 py-1 text-left text-[13px] text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    {t.title}
                  </button>
                </li>
              ))}
              {due.length > SHOWN_PER_DAY && <li className="px-1.5 text-xs text-slate-500 dark:text-slate-400">+{due.length - SHOWN_PER_DAY} more</li>}
              {due.length === 0 && <li className="px-1.5 py-1 text-xs text-slate-400 dark:text-slate-500">Nothing due</li>}
            </ul>
            <button
              type="button"
              onClick={() => onAdd(date)}
              aria-label={`Add task on ${full}`}
              className="mt-2 inline-flex items-center gap-1 self-start rounded-md px-1.5 py-1 text-[13px] font-medium text-[#6d48b8] hover:bg-[#7a54b8]/10 dark:text-[#b79cff] dark:hover:bg-[#b79cff]/10"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add task
            </button>
          </div>
        );
      })}
    </section>
  );
};

export default UpcomingWeek;
