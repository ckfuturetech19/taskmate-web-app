import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Star } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { DEFAULT_LIST_ID, DEFAULT_LIST_NAME, type TaskView } from '@/lib/tasksView';
import type { TaskList } from '@/types/task';
import CreateMenu from './CreateMenu';
import type { PopupAnchor } from './DayPopup';

interface TasksSidebarProps {
  view: TaskView;
  onView: (view: TaskView) => void;
  lists: TaskList[];
  /** Open (not completed) task counts, keyed by list id (the default list uses DEFAULT_LIST_ID). */
  openCounts: Record<string, number>;
  allOpen: number;
  starredOpen: number;
  /** Whether a list appears as a card in All tasks. Missing means shown. */
  shown: Record<string, boolean>;
  onShown: (listId: string, shown: boolean) => void;
  /** The Create menu's Task item: the task popup beside the button. */
  onCreate: (anchor: PopupAnchor | null) => void;
  onCreateEvent: () => void;
  onCreateSchedule: () => void;
  onNewList: () => void;
}

function same(a: TaskView, b: TaskView): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind !== 'list' || b.kind !== 'list' || a.listId === b.listId;
}

/** Left panel of Tasks mode: Create, All tasks, Starred, the lists with checkboxes, and Create new list. */
export default function TasksSidebar({ view, onView, lists, openCounts, allOpen, starredOpen, shown, onShown, onCreate, onCreateEvent, onCreateSchedule, onNewList }: TasksSidebarProps) {
  const [listsOpen, setListsOpen] = useState(true);
  const allLists = [{ id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME }, ...lists.map((l) => ({ id: l.id, name: l.name }))];

  const navClass = (active: boolean) =>
    `flex w-full items-center justify-between rounded-full px-4 py-2 text-left text-sm ${
      active ? 'bg-[var(--bg-card-hover)] font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]'
    }`;

  return (
    <div className="flex flex-col gap-3 p-3">
      <CreateMenu variant="block" onEvent={onCreateEvent} onTask={onCreate} onSchedule={onCreateSchedule} />

      <nav aria-label="Task views" className="space-y-1">
        <button type="button" aria-current={same(view, { kind: 'all' }) ? 'page' : undefined} onClick={() => onView({ kind: 'all' })} className={navClass(same(view, { kind: 'all' }))}>
          <span>All tasks</span>
          <span className="text-xs text-[var(--text-muted)]">{allOpen}</span>
        </button>
        <button type="button" aria-current={same(view, { kind: 'starred' }) ? 'page' : undefined} onClick={() => onView({ kind: 'starred' })} className={navClass(same(view, { kind: 'starred' }))}>
          <span className="flex items-center gap-2">
            <Star className="h-4 w-4" aria-hidden="true" /> Starred
          </span>
          <span className="text-xs text-[var(--text-muted)]">{starredOpen}</span>
        </button>
      </nav>

      <div>
        <button
          type="button"
          aria-expanded={listsOpen}
          onClick={() => setListsOpen((o) => !o)}
          className="flex w-full items-center gap-1 px-4 py-1 text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]"
        >
          {listsOpen ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
          Lists
        </button>
        {listsOpen && (
          <ul className="mt-1 space-y-0.5">
            {allLists.map((l) => (
              <li key={l.id} className="flex items-center gap-2 rounded-full px-3 py-1 hover:bg-[var(--bg-card-hover)]">
                <Checkbox checked={shown[l.id] !== false} onCheckedChange={(c) => onShown(l.id, c === true)} aria-label={`Show ${l.name} in All tasks`} />
                <button
                  type="button"
                  aria-current={same(view, { kind: 'list', listId: l.id }) ? 'page' : undefined}
                  onClick={() => onView({ kind: 'list', listId: l.id })}
                  className={`min-w-0 flex-1 truncate text-left text-sm ${same(view, { kind: 'list', listId: l.id }) ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
                >
                  {l.name}
                </button>
                <span className="text-xs text-[var(--text-muted)]">{openCounts[l.id] ?? 0}</span>
              </li>
            ))}
          </ul>
        )}
        {listsOpen && (
          <button type="button" onClick={onNewList} className="mt-1 flex w-full items-center gap-2 rounded-full px-4 py-2 text-left text-sm text-[var(--brand-purple)] hover:bg-[var(--bg-card-hover)]">
            <Plus className="h-4 w-4" aria-hidden="true" /> Create new list
          </button>
        )}
      </div>
    </div>
  );
}
