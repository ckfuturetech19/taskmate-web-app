import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { db } from '@/lib/firebase';
import { createTask, deleteTasks, updateTask } from '@/data/repos';
import { createTaskList, deleteTaskList, renameTaskList, subscribeTaskLists } from '@/data/taskListRepo';
import { markLessonLearned, saveOnboarding } from '@/data/onboardingRepo';
import { useOnboardingAnswers } from '@/hooks/useOnboarding';
import type { CalendarSurface } from '@/lib/calendarPrefs';
import { DEFAULT_LIST_ID, DEFAULT_LIST_NAME, dueLabel, inView, isOldCompleted, listIdOf, sortTasks, type SortMode, type TaskView } from '@/lib/tasksView';
import type { Task, TaskList } from '@/types/task';
import SurfaceToggle from './SurfaceToggle';
import TaskListCard, { type NewTaskInput } from './TaskListCard';
import TasksSidebar from './TasksSidebar';
import type { PopupAnchor } from './DayPopup';

interface TasksPaneProps {
  uid: string;
  /** Every live task of the signed-in user (from useTaskData). */
  tasks: Task[];
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  surface: CalendarSurface;
  onSurface: (surface: CalendarSurface) => void;
  /** The Create menu's Task item: the task popup beside the button. */
  onCreate: (anchor: PopupAnchor | null) => void;
  onCreateEvent: () => void;
  onCreateSchedule: () => void;
  onOpenTask: (task: Task) => void;
}

type Pending =
  | { kind: 'newList' }
  | { kind: 'rename'; list: TaskList }
  | { kind: 'deleteList'; list: TaskList; taskIds: string[] }
  | { kind: 'deleteCompleted'; taskIds: string[] }
  | { kind: 'cleanUp'; taskIds: string[] }
  | null;

interface Card {
  key: string;
  title: string;
  kind: 'list' | 'starred';
  isDefault: boolean;
  listId: string;
  tasks: Task[];
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong. Try again.';
}

function pendingCopy(p: Pending): { title: string; description: string; action: string; destructive: boolean; input: boolean } {
  switch (p?.kind) {
    case 'newList':
      return { title: 'Create new list', description: 'Lists group related tasks. You can rename or delete them later.', action: 'Create', destructive: false, input: true };
    case 'rename':
      return { title: 'Rename list', description: 'Choose a new name for this list.', action: 'Save', destructive: false, input: true };
    case 'deleteList':
      return {
        title: `Delete “${p.list.name}”?`,
        description: `This deletes the list and its ${p.taskIds.length} task${p.taskIds.length === 1 ? '' : 's'}.`,
        action: 'Delete list',
        destructive: true,
        input: false,
      };
    case 'deleteCompleted':
      return {
        title: 'Delete all completed tasks?',
        description: `${p.taskIds.length} completed task${p.taskIds.length === 1 ? '' : 's'} in this list will be deleted.`,
        action: 'Delete',
        destructive: true,
        input: false,
      };
    case 'cleanUp':
      return {
        title: 'Clean up old tasks?',
        description: `${p.taskIds.length} task${p.taskIds.length === 1 ? '' : 's'} completed more than 30 days ago will be deleted.`,
        action: 'Clean up',
        destructive: true,
        input: false,
      };
    default:
      return { title: '', description: '', action: '', destructive: false, input: false };
  }
}

/** Opens a plain print view of one list. Needs pop-ups to be allowed for the site. */
function printTasks(title: string, list: Task[]): void {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) {
    toast('Allow pop-ups for this site to print the list.');
    return;
  }
  const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);
  const items = list
    .map((t) => {
      const due = dueLabel(t.dueDate);
      return `<li>${t.isCompleted ? '&#9745;' : '&#9744;'} ${esc(t.title || 'Untitled')}${due ? ` <small>${esc(due)}</small>` : ''}</li>`;
    })
    .join('');
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}li{margin:8px 0}small{color:#666;margin-left:6px}</style></head><body><h1>${esc(title)}</h1><ul style="list-style:none;padding:0">${items || '<li>No tasks</li>'}</ul></body></html>`,
  );
  w.document.close();
  w.focus();
  w.print();
}

/**
 * Tasks mode: the sidebar and the list cards, in place of the calendar grid.
 * Reads the lists live and writes through the same entitlement-guarded repos as the rest of the app.
 */
export default function TasksPane({ uid, tasks, sidebarOpen, onToggleSidebar, surface, onSurface, onCreate, onCreateEvent, onCreateSchedule, onOpenTask }: TasksPaneProps) {
  const ctx = useMemo(() => ({ db, uid }), [uid]);
  const [lists, setLists] = useState<TaskList[]>([]);
  const [viewState, setViewState] = useState<TaskView>({ kind: 'all' });
  // Which lists show in All tasks, and each card's sort, are saved on the account so every device shows the same.
  const { answers: prefs } = useOnboardingAnswers(uid);
  const shown: Record<string, boolean> = prefs.taskListsShown ?? {};
  const sorts = (prefs.taskSorts ?? {}) as Record<string, SortMode>;
  const savePrefs = (patch: { taskListsShown?: Record<string, boolean>; taskSorts?: Record<string, SortMode> }) => {
    saveOnboarding(uid, patch).catch(() => toast('Could not save that. Try again.'));
  };
  const [pending, setPending] = useState<Pending>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!uid) return;
    return subscribeTaskLists({ db, uid }, setLists, (e) => toast(`Could not load lists: ${e.message}`));
  }, [uid]);

  // A list deleted elsewhere falls back to All tasks.
  const view: TaskView =
    viewState.kind === 'list' && viewState.listId !== DEFAULT_LIST_ID && !lists.some((l) => l.id === viewState.listId) ? { kind: 'all' } : viewState;

  const openCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tasks) {
      if (t.isCompleted) continue;
      const key = listIdOf(t);
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [tasks]);
  const allOpen = Object.values(openCounts).reduce((sum, n) => sum + n, 0);
  const starredOpen = tasks.filter((t) => t.starred === true && !t.isCompleted).length;

  const listTitle =
    view.kind === 'all'
      ? 'All tasks'
      : view.kind === 'starred'
        ? 'Starred'
        : view.listId === DEFAULT_LIST_ID
          ? DEFAULT_LIST_NAME
          : lists.find((l) => l.id === view.listId)?.name ?? DEFAULT_LIST_NAME;

  const cards: Card[] = ((): Card[] => {
    if (view.kind === 'starred') {
      return [{ key: 'starred', title: 'Starred', kind: 'starred', isDefault: false, listId: '', tasks: tasks.filter((t) => t.starred === true) }];
    }
    if (view.kind === 'list') {
      return [{ key: view.listId, title: listTitle, kind: 'list', isDefault: view.listId === DEFAULT_LIST_ID, listId: view.listId, tasks: tasks.filter((t) => inView(t, view)) }];
    }
    return [{ id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME }, ...lists.map((l) => ({ id: l.id, name: l.name }))]
      .filter((l) => shown[l.id] !== false)
      .map((l) => ({
        key: l.id,
        title: l.name,
        kind: 'list' as const,
        isDefault: l.id === DEFAULT_LIST_ID,
        listId: l.id,
        tasks: tasks.filter((t) => listIdOf(t) === l.id),
      }));
  })();

  const sortFor = (card: Card): SortMode => sorts[card.key] ?? (card.kind === 'starred' ? 'starred' : 'order');

  const addTask = (listId: string) => async (input: NewTaskInput): Promise<boolean> => {
    try {
      await createTask(ctx, {
        title: input.title,
        description: input.details || undefined,
        dueDate: input.dueDate,
        durationMinutes: 30,
        recurrenceType: input.recurrenceType,
        isRecurring: input.recurrenceType !== 'none',
        listId: listId === DEFAULT_LIST_ID ? undefined : listId,
        starred: false,
        position: Date.now(),
        priorityLevel: 'none',
        isCompleted: false,
      });
      // Lesson 5 "Add tasks to a project": a list is this app's project.
      if (listId !== DEFAULT_LIST_ID) markLessonLearned(uid, 'l05');
      return true;
    } catch (e) {
      toast(errorText(e));
      return false;
    }
  };

  const withId = async (task: Task, work: (id: string) => Promise<unknown>) => {
    if (!task.id) return;
    try {
      await work(task.id);
    } catch (e) {
      toast(errorText(e));
    }
  };

  const toggle = (task: Task) => void withId(task, (id) => updateTask(ctx, id, { isCompleted: !task.isCompleted }));
  // Lesson 15 "Star important tasks": ticked the first time a task is starred.
  const star = (task: Task) =>
    void withId(task, async (id) => {
      await updateTask(ctx, id, { starred: !task.starred });
      if (!task.starred) markLessonLearned(uid, 'l15');
    });

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      switch (pending.kind) {
        case 'newList':
          await createTaskList(ctx, name);
          toast(`Created ${name.trim()}`);
          break;
        case 'rename':
          await renameTaskList(ctx, pending.list.id, name);
          toast('List renamed');
          break;
        case 'deleteList':
          await deleteTaskList(ctx, pending.list.id, pending.taskIds);
          if (view.kind === 'list' && view.listId === pending.list.id) setViewState({ kind: 'all' });
          toast('List deleted');
          break;
        case 'deleteCompleted':
          await deleteTasks(ctx, pending.taskIds);
          toast(`Deleted ${pending.taskIds.length} completed task${pending.taskIds.length === 1 ? '' : 's'}`);
          break;
        case 'cleanUp':
          await deleteTasks(ctx, pending.taskIds);
          toast(`Cleaned up ${pending.taskIds.length} old task${pending.taskIds.length === 1 ? '' : 's'}`);
          break;
      }
      setPending(null);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = pendingCopy(pending);
  const needsName = pending?.kind === 'newList' || pending?.kind === 'rename';

  return (
    <>
      {sidebarOpen && (
        <aside aria-label="Tasks sidebar" className="hidden w-64 shrink-0 overflow-y-auto border-r border-[var(--border-default)] bg-[var(--bg-card)] md:block">
          <TasksSidebar
            view={view}
            onView={setViewState}
            lists={lists}
            openCounts={openCounts}
            allOpen={allOpen}
            starredOpen={starredOpen}
            shown={shown}
            onShown={(id, v) => savePrefs({ taskListsShown: { ...shown, [id]: v } })}
            onCreate={onCreate}
            onCreateEvent={onCreateEvent}
            onCreateSchedule={onCreateSchedule}
            onNewList={() => {
              setName('');
              setPending({ kind: 'newList' });
            }}
          />
        </aside>
      )}

      <main aria-label="Tasks" className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={sidebarOpen ? 'Hide side panel' : 'Show side panel'}
            title={sidebarOpen ? 'Hide side panel' : 'Show side panel'}
            aria-expanded={sidebarOpen}
            onClick={onToggleSidebar}
            className="rounded-full"
          >
            <PanelLeft className="h-5 w-5" />
          </Button>
          <h2 className="min-w-0 truncate text-[20px] font-medium text-[var(--text-primary)]">{listTitle}</h2>
          <div className="ml-auto">
            <SurfaceToggle surface={surface} onChange={onSurface} />
          </div>
        </div>

        {cards.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No lists are shown. Tick a list in the side panel to show it here.</p>
        ) : (
          <div className="mx-auto grid w-full max-w-3xl gap-4">
            {cards.map((card) => {
              const list = lists.find((l) => l.id === card.listId);
              const sort = sortFor(card);
              return (
                <TaskListCard
                  key={card.key}
                  title={card.title}
                  kind={card.kind}
                  isDefault={card.isDefault}
                  tasks={card.tasks}
                  sort={sort}
                  onSort={(s) => savePrefs({ taskSorts: { ...sorts, [card.key]: s } })}
                  onAdd={addTask(card.listId)}
                  onToggle={toggle}
                  onStar={star}
                  onOpen={onOpenTask}
                  onRename={() => {
                    if (!list) return;
                    setName(list.name);
                    setPending({ kind: 'rename', list });
                  }}
                  onDelete={() => {
                    if (!list) return;
                    setPending({ kind: 'deleteList', list, taskIds: card.tasks.map((t) => t.id).filter((id): id is string => !!id) });
                  }}
                  onPrint={() => printTasks(card.title, sortTasks(card.tasks, sort))}
                  onDeleteCompleted={() => setPending({ kind: 'deleteCompleted', taskIds: card.tasks.filter((t) => t.isCompleted && t.id).map((t) => t.id as string) })}
                  onCleanUp={() => setPending({ kind: 'cleanUp', taskIds: card.tasks.filter((t) => t.id && isOldCompleted(t)).map((t) => t.id as string) })}
                />
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.description}</DialogDescription>
          </DialogHeader>
          {needsName && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (name.trim() && !busy) void confirm();
              }}
            >
              <Input aria-label="List name" placeholder="List name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </form>
          )}
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={copy.destructive ? 'destructive' : 'default'}
              className="rounded-full"
              onClick={() => void confirm()}
              disabled={busy || (needsName && !name.trim())}
            >
              {copy.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
