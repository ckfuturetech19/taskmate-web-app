import { useState, type FormEvent } from 'react';
import { CheckCheck, Eraser, MoreVertical, Pencil, Plus, Printer, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { REPEAT_OPTIONS, SORT_OPTIONS, isOldCompleted, dueLabel, quickDue, sortTasks, type SortMode } from '@/lib/tasksView';
import type { RecurrenceType, Task } from '@/types/task';

export interface NewTaskInput {
  title: string;
  details: string;
  dueDate?: string;
  recurrenceType: RecurrenceType;
}

interface TaskListCardProps {
  title: string;
  /** 'list' shows the add row and the list menu; 'starred' only shows tasks and sorting. */
  kind: 'list' | 'starred';
  isDefault: boolean;
  tasks: Task[];
  sort: SortMode;
  onSort: (sort: SortMode) => void;
  /** Resolves true when the task was saved (the form then clears), false when it was refused (the text stays). */
  onAdd: (input: NewTaskInput) => Promise<boolean>;
  onToggle: (task: Task) => void;
  onStar: (task: Task) => void;
  onOpen: (task: Task) => void;
  onRename: () => void;
  onDelete: () => void;
  onPrint: () => void;
  onDeleteCompleted: () => void;
  onCleanUp: () => void;
}

type DueChoice = 'none' | 'today' | 'tomorrow' | 'custom';

/** The inline "Add a task" form: title, details, quick date chips, a date or time picker and repeat. */
function AddRow({ onAdd }: { onAdd: (input: NewTaskInput) => Promise<boolean> }) {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [due, setDue] = useState<DueChoice>('none');
  const [picked, setPicked] = useState('');
  const [repeat, setRepeat] = useState<RecurrenceType>('none');
  const [busy, setBusy] = useState(false);

  const dueDate = (): string | undefined => {
    if (due === 'today') return quickDue(0);
    if (due === 'tomorrow') return quickDue(1);
    if (due === 'custom' && picked) {
      const d = new Date(picked);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }
    return undefined;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      const saved = await onAdd({ title: title.trim(), details: details.trim(), dueDate: dueDate(), recurrenceType: repeat });
      if (saved) {
        setTitle('');
        setDetails('');
        setDue('none');
        setPicked('');
        setRepeat('none');
      }
    } finally {
      setBusy(false);
    }
  };

  const chip = (value: DueChoice, label: string) => (
    <button
      type="button"
      aria-pressed={due === value}
      onClick={() => setDue(due === value ? 'none' : value)}
      className={`rounded-full border px-3 py-1 text-xs ${due === value ? 'border-[var(--brand-purple)] bg-[var(--brand-purple)] text-white' : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]'}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} aria-label="Add a task" className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-base)] p-3">
      <Input aria-label="Task title" placeholder="Add a task" value={title} onChange={(e) => setTitle(e.target.value)} />
      <Input aria-label="Task details" placeholder="Details" className="h-8 text-sm" value={details} onChange={(e) => setDetails(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        {chip('today', 'Today')}
        {chip('tomorrow', 'Tomorrow')}
        <input
          type="datetime-local"
          aria-label="Pick date or time"
          value={picked}
          onChange={(e) => {
            setPicked(e.target.value);
            setDue(e.target.value ? 'custom' : 'none');
          }}
          className="rounded-md border border-[var(--border-default)] bg-transparent px-2 py-1 text-xs text-[var(--text-secondary)]"
        />
        <select
          aria-label="Repeat"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value as RecurrenceType)}
          className="rounded-md border border-[var(--border-default)] bg-transparent px-2 py-1 text-xs text-[var(--text-secondary)]"
        >
          {REPEAT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" className="ml-auto rounded-full" disabled={!title.trim() || busy}>
          <Plus className="mr-1 h-4 w-4" /> Add
        </Button>
      </div>
    </form>
  );
}

/** One task list as a card: header with the list menu, add row, open tasks and completed tasks. */
export default function TaskListCard({
  title,
  kind,
  isDefault,
  tasks,
  sort,
  onSort,
  onAdd,
  onToggle,
  onStar,
  onOpen,
  onRename,
  onDelete,
  onPrint,
  onDeleteCompleted,
  onCleanUp,
}: TaskListCardProps) {
  const sorted = sortTasks(tasks, sort);
  const open = sorted.filter((t) => !t.isCompleted);
  const done = sorted.filter((t) => t.isCompleted);
  const cleanable = done.filter((t) => isOldCompleted(t)).length;

  const row = (t: Task) => {
    const label = dueLabel(t.dueDate);
    return (
      <li key={t.id} className="flex items-center gap-3 px-3 py-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={!!t.isCompleted}
          aria-label={`${t.isCompleted ? 'Mark not done' : 'Mark done'}: ${t.title}`}
          onClick={() => onToggle(t)}
          className={`h-5 w-5 shrink-0 rounded-full border-2 ${t.isCompleted ? 'border-[var(--brand-purple)] bg-[var(--brand-purple)]' : 'border-[var(--text-secondary)] hover:border-[var(--brand-purple)]'}`}
        />
        <button type="button" onClick={() => onOpen(t)} className="min-w-0 flex-1 text-left">
          <span className={`block truncate text-sm ${t.isCompleted ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'}`}>{t.title || 'Untitled'}</span>
          {label && <span className="block truncate text-xs text-[var(--text-secondary)]">{label}</span>}
        </button>
        <button
          type="button"
          aria-pressed={!!t.starred}
          aria-label={t.starred ? `Unstar ${t.title}` : `Star ${t.title}`}
          onClick={() => onStar(t)}
          className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
        >
          <Star className={`h-4 w-4 ${t.starred ? 'fill-[var(--brand-purple)] text-[var(--brand-purple)]' : ''}`} aria-hidden="true" />
        </button>
      </li>
    );
  };

  return (
    <section aria-label={title} className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] shadow-sm">
      <header className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-3">
        <h3 className="min-w-0 truncate text-base font-medium text-[var(--text-primary)]">{title}</h3>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full" aria-label={`${title} list options`} title="List options">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 rounded-xl">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => onSort(v as SortMode)}>
              {SORT_OPTIONS.map((o) => (
                <DropdownMenuRadioItem key={o.value} value={o.value}>
                  {o.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            {kind === 'list' && (
              <>
                <DropdownMenuItem disabled={isDefault} onSelect={onRename}>
                  <Pencil className="mr-2 h-4 w-4" /> Rename list
                </DropdownMenuItem>
                <DropdownMenuItem disabled={isDefault} onSelect={onDelete}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete list
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem onSelect={onPrint}>
              <Printer className="mr-2 h-4 w-4" /> Print list
            </DropdownMenuItem>
            {kind === 'list' && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={done.length === 0} onSelect={onDeleteCompleted}>
                  <CheckCheck className="mr-2 h-4 w-4" /> Delete all completed tasks
                </DropdownMenuItem>
                <DropdownMenuItem disabled={cleanable === 0} onSelect={onCleanUp}>
                  <Eraser className="mr-2 h-4 w-4" /> Clean up old tasks
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="space-y-3 p-4">
        {kind === 'list' && <AddRow onAdd={onAdd} />}

        {sorted.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">{kind === 'starred' ? 'No starred tasks' : 'No tasks yet'}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {kind === 'starred' ? 'Star a task to see it here.' : 'Add a task above, or create one from the calendar.'}
            </p>
          </div>
        ) : (
          <>
            {open.length > 0 && <ul className="divide-y divide-[var(--border-default)]" aria-label="Open tasks">{open.map(row)}</ul>}
            {done.length > 0 && (
              <div>
                <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Completed ({done.length})</p>
                <ul className="divide-y divide-[var(--border-default)]" aria-label="Completed tasks">{done.map(row)}</ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
