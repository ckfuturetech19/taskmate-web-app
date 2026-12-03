import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Flame, Medal } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useTaskContext } from '@/contexts/TaskContext';
import { useOnboardingAnswers } from '@/hooks/useOnboarding';
import { markLessonLearned, setDailyGoal } from '@/data/onboardingRepo';
import {
  clampGoal,
  completionsByDay,
  DEFAULT_DAILY_GOAL,
  MAX_DAILY_GOAL,
  MIN_DAILY_GOAL,
  POINTS_GOAL_BONUS,
  POINTS_PER_TASK,
  summarizeProductivity,
  type ProductivitySummary,
} from '@/lib/productivity';
import { cn } from '@/lib/utils';

type View = 'daily' | 'weekly' | 'points';
const VIEWS: { id: View; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'points', label: 'Points' },
];

/** A circular gauge. `children` sit in the middle. */
const Ring = ({ percent, size, stroke, children }: { percent: number; size: number; stroke: number; children?: ReactNode }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-white/10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - percent / 100)}
          className="stroke-[#7a54b8] transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none dark:stroke-[#b79cff]"
        />
      </svg>
      {children && <div className="absolute inset-0 flex items-center justify-center">{children}</div>}
    </div>
  );
};

/**
 * The header button that shows today's count against the daily goal, and the productivity popup behind it.
 * Numbers come from the tasks already loaded, so the button stays current as tasks are finished.
 */
export const ProductivityButton = () => {
  const { user } = useAuth();
  const { tasks } = useTaskContext();
  const uid = user?.id ?? '';
  const { answers } = useOnboardingAnswers(uid || null);
  const [open, setOpen] = useState(false);
  const goal = clampGoal(answers.dailyGoal ?? DEFAULT_DAILY_GOAL);
  const s = useMemo(() => {
    const now = new Date();
    return summarizeProductivity(completionsByDay(tasks, now), goal, now);
  }, [tasks, goal]);

  if (!uid) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Productivity: ${s.today} of ${s.goal} ${s.goal === 1 ? 'task' : 'tasks'} done today. Open`}
        data-testid="productivity-button"
        className="flex h-9 items-center gap-2 rounded-lg px-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
      >
        <Ring percent={s.percent} size={22} stroke={3} />
        <span className="hidden text-[13px] font-semibold tabular-nums sm:inline" aria-hidden="true">
          {s.today}/{s.goal}
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <ProductivityBody uid={uid} s={s} />
        </DialogContent>
      </Dialog>
    </>
  );
};

/** The popup's contents. It is mounted only while the dialog is open, so each opening starts on Daily. */
const ProductivityBody = ({ uid, s }: { uid: string; s: ProductivitySummary }) => {
  const [view, setView] = useState<View>('daily');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setDraft(String(s.goal));
    setError('');
    setEditing(true);
  };

  const saveGoal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const n = Number(draft);
    if (!Number.isInteger(n) || n < MIN_DAILY_GOAL || n > MAX_DAILY_GOAL) {
      setError(`Enter a whole number from ${MIN_DAILY_GOAL} to ${MAX_DAILY_GOAL}.`);
      return;
    }
    setSaving(true);
    try {
      await setDailyGoal(uid, n);
      markLessonLearned(uid, 'l25');
      setEditing(false);
      toast(`Daily goal set to ${n} ${n === 1 ? 'task' : 'tasks'}.`);
    } catch {
      setError('Could not save your goal. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const streakText = s.streak === 0 ? 'No streak yet' : `${s.streak} ${s.streak === 1 ? 'day' : 'days'} streak`;
  const left = s.goal - s.today;
  const peak = Math.max(s.goal, ...s.week.map((b) => b.count), 1);

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Productivity</DialogTitle>
        <DialogDescription>Your daily goal, streak and points, counted from your own tasks.</DialogDescription>
      </DialogHeader>

      <div role="tablist" aria-label="Productivity views" className="grid grid-cols-3 rounded-lg bg-slate-100 p-1 dark:bg-white/5">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`productivity-tab-${v.id}`}
            aria-selected={view === v.id}
            aria-controls={`productivity-panel-${v.id}`}
            onClick={() => setView(v.id)}
            className={cn(
              'h-8 rounded-md text-sm font-medium transition-colors',
              view === v.id ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1c1c26] dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'daily' && (
        <div role="tabpanel" id="productivity-panel-daily" aria-labelledby="productivity-tab-daily" className="space-y-5">
          <div className="flex items-center gap-5">
            <Ring percent={s.percent} size={96} stroke={8}>
              {s.metToday ? (
                <Medal role="img" aria-label="Goal met" className="h-9 w-9 text-[#7a54b8] dark:text-[#b79cff]" />
              ) : (
                <span className="text-2xl font-semibold tabular-nums">{s.today}</span>
              )}
            </Ring>
            <div className="min-w-0">
              <p className="text-[17px] font-semibold text-slate-900 dark:text-white">{s.metToday ? 'Goal met today' : `${s.today} of ${s.goal} done today`}</p>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {s.metToday ? `${s.today} ${s.today === 1 ? 'task' : 'tasks'} finished. Well done.` : `${left} more ${left === 1 ? 'task' : 'tasks'} to reach your goal.`}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                <Flame className={cn('h-4 w-4', s.streak ? 'text-orange-500' : 'text-slate-400')} aria-hidden="true" />
                {streakText}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-white/10">
            {editing ? (
              <form onSubmit={saveGoal} noValidate className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="productivity-goal" className="text-sm text-slate-700 dark:text-slate-200">
                    Tasks a day
                  </label>
                  <input
                    id="productivity-goal"
                    type="number"
                    inputMode="numeric"
                    min={MIN_DAILY_GOAL}
                    max={MAX_DAILY_GOAL}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setError('');
                    }}
                    aria-invalid={!!error}
                    aria-describedby={error ? 'productivity-goal-error' : undefined}
                    className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a54b8] dark:border-white/15 dark:bg-[#12121a]"
                  />
                  <button type="submit" disabled={saving} className="h-9 rounded-lg bg-[#7a54b8] px-4 text-sm font-semibold text-white hover:bg-[#6a47a6] disabled:opacity-60">
                    Save goal
                  </button>
                  <button type="button" onClick={() => setEditing(false)} className="h-9 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
                    Cancel
                  </button>
                </div>
                {error && (
                  <p id="productivity-goal-error" role="alert" className="text-sm text-red-600 dark:text-red-400">
                    {error}
                  </p>
                )}
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Daily goal: <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{s.goal}</span> {s.goal === 1 ? 'task' : 'tasks'}
                </p>
                <button type="button" onClick={startEdit} className="text-sm font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]">
                  Edit goal
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {view === 'weekly' && (
        <div role="tabpanel" id="productivity-panel-weekly" aria-labelledby="productivity-tab-weekly" className="space-y-3">
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-white/[0.03]">
            <div
              className="relative h-32"
              role="img"
              aria-label={`Tasks finished in the last 7 days: ${s.week.map((b) => `${b.label} ${b.count}`).join(', ')}. Daily goal ${s.goal}.`}
            >
              <div className="absolute inset-x-0 border-t border-dashed border-[#2f9e97]" style={{ bottom: `${(s.goal / peak) * 100}%` }} aria-hidden="true" />
              <div className="flex h-full items-end gap-2">
                {s.week.map((b) => (
                  <div key={b.key} className="flex h-full flex-1 flex-col justify-end">
                    <div className="w-full rounded-t-md bg-[#7a54b8] dark:bg-[#b79cff]" style={{ height: `${b.count ? Math.max(6, (b.count / peak) * 100) : 0}%` }} />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              {s.week.map((b) => (
                <div key={b.key} className="flex-1 text-center">
                  <span className={cn('block text-xs', b.isToday ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400')}>{b.label}</span>
                  <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">{b.count}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {s.weekCompleted} {s.weekCompleted === 1 ? 'task' : 'tasks'} this week. Goal met on {s.daysMetThisWeek} of 7 days.
          </p>
        </div>
      )}

      {view === 'points' && (
        <div role="tabpanel" id="productivity-panel-points" aria-labelledby="productivity-tab-points" className="space-y-3">
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 p-4 dark:border-white/10">
              <dt className="text-sm text-slate-500 dark:text-slate-400">Today</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{s.todayPoints}</dd>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 dark:border-white/10">
              <dt className="text-sm text-slate-500 dark:text-slate-400">This week</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{s.weekPoints}</dd>
            </div>
            <div className="col-span-2 rounded-lg border border-slate-200 p-4 dark:border-white/10">
              <dt className="text-sm text-slate-500 dark:text-slate-400">Last 90 days</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{s.totalPoints}</dd>
            </div>
          </dl>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            You earn {POINTS_PER_TASK} points for each task you finish, and {POINTS_GOAL_BONUS} more on a day you reach your goal of {s.goal}.
          </p>
        </div>
      )}
    </div>
  );
};

export default ProductivityButton;
