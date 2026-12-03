import { useEffect, useState } from 'react';
import { Lock, Plus, X } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { btnPrimary, btnSecondary, formatDue, inputCls } from '@/components/app/kit';
import ReminderPermissionNotice from '@/components/notifications/ReminderPermissionNotice';
import { LockedFieldDialog } from '@/components/premium/LockedFieldDialog';
import type { PaidField } from '@/lib/paidFields';
import type { TaskSeed } from '@/lib/taskDraft';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { cn } from '@/lib/utils';
import type { PriorityLevel, RecurrenceType, SubTask, Task } from '@/types/task';

/** ISO <-> value of <input type="datetime-local"> (local time, no seconds). */
export const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => {
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

const PRIORITIES: PriorityLevel[] = ['none', 'low', 'medium', 'high'];
const REPEATS: Array<[RecurrenceType, string]> = [['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']];

/** A paid field a Free user sees but cannot set: a dashed row with a Pro badge and a lock. Clicking it explains the field. */
const LockedRow = ({ label, hint, onOpen }: { label: string; hint: string; onOpen: () => void }) => (
  <div>
    <span className="mb-1.5 block text-sm font-medium">{label}</span>
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${label}: part of Pro. Show details`}
      className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 px-3 text-left text-sm text-slate-500 hover:bg-slate-50 dark:border-white/15 dark:text-slate-400 dark:hover:bg-white/5"
    >
      <span className="truncate">{hint}</span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="rounded bg-[#7a54b8]/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#6d48b8] dark:bg-[#b79cff]/15 dark:text-[#cdbbff]">PRO</span>
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </button>
  </div>
);

interface Props {
  open: boolean;
  task: Task | null;
  /** index used for the colour of new tasks (same rule as the mobile app: count % 12) */
  nextColorIndex: number;
  /** When creating a task, the due date to start from (ISO), e.g. a day picked on the Upcoming week strip. */
  defaultDue?: string;
  /** A new task that starts from the Create popup: its title, notes, repeat and list. */
  seed?: TaskSeed;
  /** Pro unlocks the paid fields (deadline, and the reminder rows). Free users see them locked. */
  isPro: boolean;
  onClose: () => void;
  onSave: (data: Partial<Task> & { title: string }) => Promise<void>;
}

/**
 * Lean create/edit panel. It only sends the fields it manages, so editing a task never wipes
 * things set on the phone (category, tags, group, colour, time window...).
 */
const TaskEditor = ({ open, task, nextColorIndex, defaultDue, seed, isPro, onClose, onSave }: Props) => {
  const perm = useNotificationPermission();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [due, setDue] = useState('');
  const [deadline, setDeadline] = useState('');
  const [lockedField, setLockedField] = useState<PaidField | null>(null);
  const [reminder, setReminder] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('none');
  const [repeat, setRepeat] = useState<RecurrenceType>('none');
  const [focusMin, setFocusMin] = useState('');
  const [subs, setSubs] = useState<SubTask[]>([]);
  const [newSub, setNewSub] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? seed?.title ?? '');
    setDescription(task?.description ?? seed?.description ?? '');
    // A new task starts from the day picked on the week strip (defaultDue); an edit starts from its own due date.
    setDue(toLocalInput(task ? task.dueDate : defaultDue));
    setDeadline(toLocalInput(task?.deadline));
    setLockedField(null);
    setReminder(toLocalInput(task?.reminder));
    setPriority(task?.priorityLevel ?? 'none');
    setRepeat((task?.recurrenceType as RecurrenceType) ?? seed?.repeat ?? 'none');
    setFocusMin(task?.focusTimerEnabled && task.focusDurationMinutes ? String(task.focusDurationMinutes) : '');
    setSubs(task?.subtasks ?? []);
    setNewSub('');
    setError('');
    setSaving(false);
  }, [open, task, defaultDue, seed]);

  const addSub = () => {
    const t = newSub.trim();
    if (!t) return;
    setSubs((s) => [...s, { id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, title: t, completed: false }]);
    setNewSub('');
  };

  const reminderChanged = fromLocalInput(reminder) !== (task?.reminder ? new Date(task.reminder).toISOString() : undefined);
  const reminderLocked = perm.state !== 'granted';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Give the task a title.');
    if (reminder && !due) return setError('Set a due date to add a reminder.');
    if (reminder && reminderChanged && reminderLocked) return setError('Allow notifications to set a reminder, or clear the reminder.');
    const mins = focusMin.trim() ? Number(focusMin) : 0;
    if (focusMin.trim() && (!Number.isFinite(mins) || mins <= 0 || mins > 240)) return setError('Focus length must be between 1 and 240 minutes.');
    setSaving(true);
    setError('');
    const rem = fromLocalInput(reminder);
    const data: Partial<Task> & { title: string } = {
      title: title.trim(),
      description: description.trim() || undefined,
      dueDate: fromLocalInput(due) ?? (task?.dueDate ? (null as unknown as string) : undefined),
      // A Free user's deadline is not sent at all, so saving never touches a deadline set on the phone.
      ...(isPro ? { deadline: fromLocalInput(deadline) ?? (task?.deadline ? (null as unknown as string) : undefined) } : {}),
      reminder: rem ?? (task?.reminder ? (null as unknown as string) : undefined),
      reminderUtc: rem ?? (task?.reminderUtc ? (null as unknown as string) : undefined),
      priorityLevel: priority,
      recurrenceType: repeat,
      isRecurring: repeat !== 'none',
      recurrenceFrequency: 1,
      subtasks: subs,
      focusTimerEnabled: mins > 0,
      focusDurationMinutes: mins > 0 ? mins : 25,
    };
    if (!task) {
      data.colorIndex = nextColorIndex;
      if (seed?.listId) data.listId = seed.listId;
    }
    try {
      await onSave(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the task.');
      setSaving(false);
    }
  };

  return (
    <>
    <Sheet open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto border-slate-200 bg-white p-0 dark:border-white/10 dark:bg-[#12121a] sm:max-w-[460px]">
        <form onSubmit={save} className="flex min-h-full flex-col" noValidate>
          <div className="border-b border-slate-200 p-5 pr-12 dark:border-white/10">
            <SheetTitle className="text-lg font-semibold tracking-tight">{task ? 'Edit task' : 'New task'}</SheetTitle>
            <SheetDescription className="sr-only">Task details</SheetDescription>
          </div>

          <div className="flex-1 space-y-5 p-5">
            <div>
              <label htmlFor="te-title" className="mb-1.5 flex justify-between text-sm font-medium">Title <span className="font-normal text-slate-400">{title.length}/100</span></label>
              <input id="te-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className={inputCls} autoFocus />
            </div>

            <div>
              <label htmlFor="te-desc" className="mb-1.5 block text-sm font-medium">Description <span className="font-normal text-slate-500">(optional)</span></label>
              <textarea id="te-desc" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} rows={3} className={`${inputCls} h-auto py-2`} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="te-due" className="mb-1.5 block text-sm font-medium">Due</label>
                <input id="te-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="te-rep" className="mb-1.5 block text-sm font-medium">Repeat</label>
                <select id="te-rep" value={repeat} onChange={(e) => setRepeat(e.target.value as RecurrenceType)} className={inputCls}>
                  {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>

            {isPro ? (
              <div>
                <label htmlFor="te-deadline" className="mb-1.5 block text-sm font-medium">Deadline <span className="font-normal text-slate-500">(optional)</span></label>
                <input id="te-deadline" type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} />
              </div>
            ) : (
              // A deadline set on the phone shows here, read-only, so a Free user can see it without being able to change it.
              <LockedRow label="Deadline" hint={task?.deadline ? `Set to ${formatDue(task.deadline)}` : 'Set a deadline'} onOpen={() => setLockedField('deadline')} />
            )}

            <div>
              <span id="te-pri" className="mb-1.5 block text-sm font-medium">Priority</span>
              <div role="radiogroup" aria-labelledby="te-pri" className="flex gap-1.5">
                {PRIORITIES.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={priority === p} onClick={() => setPriority(p)}
                    className={cn('h-9 flex-1 rounded-lg border text-sm font-medium capitalize transition-colors', priority === p ? 'border-[#7a54b8] bg-[#7a54b8]/10 text-[#5f3d9c] dark:border-[#b79cff] dark:bg-[#b79cff]/10 dark:text-[#cdbbff]' : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5')}>
                    {p === 'none' ? 'None' : p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="te-rem" className="mb-1.5 flex items-center justify-between text-sm font-medium">
                <span>Reminder <span className="font-normal text-slate-500">(optional)</span></span>
                {reminder && <button type="button" onClick={() => setReminder('')} className="text-xs font-normal text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">Clear</button>}
              </label>
              <input
                id="te-rem"
                type="datetime-local"
                value={reminder}
                max={due || undefined}
                disabled={perm.state === 'checking' || (reminderLocked && !reminder)}
                onChange={(e) => setReminder(e.target.value)}
                className={cn(inputCls, 'disabled:opacity-50')}
              />
              <div className="mt-2"><ReminderPermissionNotice state={perm.state} browser={perm.browser} hasReminder={!!reminder} onAllow={() => void perm.request()} onRecheck={() => void perm.recheck()} /></div>
              {!isPro && (
                <div className="mt-3 space-y-5">
                  <LockedRow label="More reminders" hint="Add more reminders" onOpen={() => setLockedField('extraReminder')} />
                  <LockedRow label="Location reminders" hint="Remind me near a place" onOpen={() => setLockedField('location')} />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="te-focus" className="mb-1.5 block text-sm font-medium">Focus session length <span className="font-normal text-slate-500">(minutes, optional)</span></label>
              <input id="te-focus" inputMode="numeric" value={focusMin} onChange={(e) => setFocusMin(e.target.value.replace(/[^\d]/g, ''))} placeholder="25" className={`${inputCls} w-28`} />
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-medium">Subtasks</span>
              {subs.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {subs.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-white/[0.04]">
                      <input type="checkbox" checked={s.completed} onChange={() => setSubs((l) => l.map((x) => (x.id === s.id ? { ...x, completed: !x.completed } : x)))} aria-label={`Done: ${s.title}`} className="h-4 w-4 accent-[#7a54b8]" />
                      <span className={cn('flex-1 break-words', s.completed && 'text-slate-400 line-through')}>{s.title}</span>
                      <button type="button" onClick={() => setSubs((l) => l.filter((x) => x.id !== s.id))} aria-label={`Remove ${s.title}`} className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <input value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } }} placeholder="Add a subtask" aria-label="New subtask" className={inputCls} maxLength={100} />
                <button type="button" onClick={addSub} className={btnSecondary} aria-label="Add subtask"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 border-t border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#12121a]">
            {error && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={onClose} disabled={saving}>Cancel</button>
              <button type="submit" className={btnPrimary} disabled={saving}>{saving ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button>
            </div>
          </div>
        </form>
      </SheetContent>
    </Sheet>
    <LockedFieldDialog field={lockedField} onClose={() => setLockedField(null)} />
    </>
  );
};

export default TaskEditor;
