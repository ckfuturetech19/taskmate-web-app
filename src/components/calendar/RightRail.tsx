import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, ChevronLeft, ChevronRight, StickyNote, X } from 'lucide-react';
import { useNotes } from '@/hooks/useLiveData';
import type { NoteDoc } from '@/data/model';
import type { Task } from '@/types/task';

export type RailPanel = 'tasks' | 'notes';

interface RightRailProps {
  panel: RailPanel | null;
  onPanel: (p: RailPanel | null) => void;
  railOpen: boolean;
  onToggleRail: (open: boolean) => void;
  tasks: Task[];
  onToggleTask: (t: Task) => void;
}

const RAIL_ICONS: { id: RailPanel; label: string; Icon: typeof CheckSquare }[] = [
  { id: 'tasks', label: 'Tasks', Icon: CheckSquare },
  { id: 'notes', label: 'Notes', Icon: StickyNote },
];

/** Narrow icon strip at the right edge. Each icon opens a side panel beside the calendar. */
export default function RightRail({ panel, onPanel, railOpen, onToggleRail, tasks, onToggleTask }: RightRailProps) {
  if (!railOpen) {
    return (
      <div className="hidden shrink-0 p-2 xl:block">
        <button
          type="button"
          aria-label="Show side rail"
          title="Show side rail"
          onClick={() => onToggleRail(true)}
          className="rounded-full p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>
    );
  }

  return (
    <>
      {panel && (
        <aside aria-label={panel === 'tasks' ? 'Tasks' : 'Notes'} className="hidden w-72 shrink-0 border-l border-[var(--border-default)] bg-[var(--bg-card)] lg:flex lg:flex-col">
          {panel === 'tasks' ? <TasksPanel tasks={tasks} onToggle={onToggleTask} onClose={() => onPanel(null)} /> : <NotesPanel onClose={() => onPanel(null)} />}
        </aside>
      )}
      <nav aria-label="Calendar side rail" className="hidden w-14 shrink-0 flex-col items-center gap-2 py-3 xl:flex">
        <button
          type="button"
          aria-label="Hide side rail"
          title="Hide side rail"
          onClick={() => onToggleRail(false)}
          className="rounded-full p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
        {RAIL_ICONS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-pressed={panel === id}
            title={label}
            onClick={() => onPanel(panel === id ? null : id)}
            className={`rounded-full p-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)] ${
              panel === id ? 'bg-[var(--brand-purple)]/15 text-[var(--brand-purple)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            <Icon className="h-5 w-5" />
          </button>
        ))}
      </nav>
    </>
  );
}

function PanelHeader({ title, onClose, link, linkLabel }: { title: string; onClose: () => void; link: string; linkLabel: string }) {
  return (
    <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
      <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
      <div className="flex items-center gap-1">
        <Link to={link} className="rounded-full px-2 py-1 text-xs font-medium text-[var(--brand-purple)] hover:underline">
          {linkLabel}
        </Link>
        <button type="button" aria-label="Close panel" onClick={onClose} className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function TasksPanel({ tasks, onToggle, onClose }: { tasks: Task[]; onToggle: (t: Task) => void; onClose: () => void }) {
  const open = useMemo(
    () =>
      tasks
        .filter((t) => !t.isCompleted && t.id)
        .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')),
    [tasks],
  );
  return (
    <>
      <PanelHeader title="Tasks" onClose={onClose} link="/tasks" linkLabel="Open Tasks" />
      {open.length === 0 ? (
        <div className="p-4 text-sm text-[var(--text-secondary)]">
          <p className="font-medium text-[var(--text-primary)]">No tasks yet</p>
          <p className="mt-1">Tasks with a date appear on the calendar.</p>
        </div>
      ) : (
        <ul className="flex-1 space-y-1 overflow-auto p-2">
          {open.map((t) => (
            <li key={t.id}>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-sm hover:bg-[var(--bg-card-hover)]">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#7B2FBE]" checked={false} onChange={() => onToggle(t)} aria-label={`Mark ${t.title} done`} />
                <span className="min-w-0">
                  <span className="block truncate text-[var(--text-primary)]">{t.title}</span>
                  {t.dueDate && (
                    <span className="block text-xs text-[var(--text-secondary)]">
                      {new Date(t.dueDate).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NotesPanel({ onClose }: { onClose: () => void }) {
  const { data: notes, loading } = useNotes();
  const recent = useMemo(
    () => notes.filter((n) => !n.isArchived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 30),
    [notes],
  );
  return (
    <>
      <PanelHeader title="Notes" onClose={onClose} link="/notes" linkLabel="Open Notes" />
      {loading ? (
        <p className="p-4 text-sm text-[var(--text-secondary)]">Loading notes…</p>
      ) : recent.length === 0 ? (
        <div className="p-4 text-sm text-[var(--text-secondary)]">
          <p className="font-medium text-[var(--text-primary)]">No notes yet</p>
          <p className="mt-1">Notes you write show up here.</p>
        </div>
      ) : (
        <ul className="flex-1 space-y-1 overflow-auto p-2">
          {recent.map((n: NoteDoc) => (
            <li key={n.id}>
              <Link to="/notes" className="block rounded-lg px-2 py-2 hover:bg-[var(--bg-card-hover)]">
                <span className="block truncate text-sm text-[var(--text-primary)]">{n.title || 'Untitled note'}</span>
                <span className="block truncate text-xs text-[var(--text-secondary)]">{n.content.split('\n')[0] || ' '}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
