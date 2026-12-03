import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Flag, Trash2 } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { useActivity, useDataContext, useMilestones, useProject, useProjectTasks, useSections, useTeams } from '@/hooks/useOrgs';
import { toast } from '@/hooks/use-toast';
import {
  EMPTY_TASK_FILTERS,
  PRIORITY_LABEL,
  PROJECT_STATUS_LABEL,
  STATUS_LABEL,
  allLabels,
  canEditProjectTasks,
  canManageProject,
  filterTasks,
  isFiltered,
  openDependencies,
  progressOf,
  sortTasks,
  type TaskFilters,
  ymd,
} from '@/lib/orgLogic';
import { useOrg } from './orgContext';
import ProjectForm from './ProjectForm';
import TaskRow from './TaskRow';
import TaskSheet from './TaskSheet';
import { Avatar, Failed, LoadingRows, PriorityBadge, ProgressBar, select } from './shared';
import { friendly, shortDate } from './format';

type Tab = 'list' | 'board' | 'milestones' | 'activity' | 'settings';

/** Compact select for the filter bar (the shared `select` is full width). */
const filterSelect = 'h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#7a54b8] dark:border-white/15 dark:bg-[#0f0f16] dark:text-slate-100';

export default function ProjectDetail() {
  const { projectId = '' } = useParams();
  const { orgId, role, uid, staff, memberName, members } = useOrg();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('list');
  const [filters, setFilters] = useState<TaskFilters>(EMPTY_TASK_FILTERS);
  const project = useProject(orgId, projectId);
  const tasks = useProjectTasks(orgId, projectId, staff);
  const sections = useSections(orgId, projectId);
  const teams = useTeams(orgId).data;
  const activity = useActivity(orgId, staff);
  const visibleTasks = useMemo(() => filterTasks(tasks.data, filters, uid), [tasks.data, filters, uid]);
  const c = useDataContext();

  // Staff with the project open create the next occurrence of each repeating task that was finished without one.
  // Finishing is often an assignee's act, and an assignee cannot create tasks, so the next staff member to look at
  // the project does it. The id is fixed per task and due day, so two people doing it at once make one task.
  const spawning = useRef(new Set<string>());
  useEffect(() => {
    if (!c || !staff) return;
    for (const t of tasks.data) {
      if (!t.repeat || t.status !== 'done' || t.nextOccurrenceId || spawning.current.has(t.id)) continue;
      spawning.current.add(t.id);
      o.createNextOccurrence(c, orgId, projectId, t)
        .catch((e) => console.warn('Could not create the next occurrence', e))
        .finally(() => spawning.current.delete(t.id));
    }
  }, [c, staff, orgId, projectId, tasks.data]);

  if (project.loading) return <LoadingRows rows={5} />;
  if (project.error) return <Failed error={project.error} />;
  if (!project.data) {
    return (
      <Panel>
        <EmptyState icon={Flag} title="Project not found" body="It may have been deleted, or you are not on its team or member list." action={<Link to={`/orgs/${orgId}/projects`} className={btnSecondary}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All projects</Link>} />
      </Panel>
    );
  }

  const p = project.data;
  const canEdit = canEditProjectTasks(role, p, uid);
  const manages = canManageProject(role, p, uid);
  const openTaskId = searchParams.get('task');
  const openTask = tasks.data.find((t) => t.id === openTaskId) ?? null;
  const progress = progressOf(tasks.data);
  const team = teams.find((t) => t.id === p.teamId);
  const tabs: Tab[] = [
    'list',
    'board',
    'milestones',
    ...(staff ? (['activity'] as Tab[]) : []),
    ...(manages ? (['settings'] as Tab[]) : []),
  ];
  const showFilters = tab === 'list' || tab === 'board';
  const openSheet = (id: string) => setSearchParams((prev) => { const next = new URLSearchParams(prev); next.set('task', id); return next; }, { replace: false });
  const closeSheet = () => setSearchParams((prev) => { const next = new URLSearchParams(prev); next.delete('task'); return next; });

  return (
    <div className="space-y-5">
      <div>
        <Link to={`/orgs/${orgId}/projects`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All projects</Link>
      </div>

      <header className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{p.name}</h2>
            {p.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{p.description}</p>}
          </div>
          <PriorityBadge priority={p.priority} />
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-slate-600 dark:text-slate-300">
          <div><dt className="inline text-slate-500">Status: </dt><dd className="inline">{PROJECT_STATUS_LABEL[p.status]}</dd></div>
          <div><dt className="inline text-slate-500">Manager: </dt><dd className="inline">{p.managerId ? memberName(p.managerId) : 'None'}</dd></div>
          <div><dt className="inline text-slate-500">Team: </dt><dd className="inline">{team?.name ?? 'None'}</dd></div>
          {(p.startDate || p.endDate) && (
            <div className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />{p.startDate ? shortDate(p.startDate) : '…'} → {p.endDate ? shortDate(p.endDate) : '…'}</div>
          )}
        </dl>
        {staff && (
          <div className="max-w-md space-y-1.5">
            <ProgressBar percent={progress.percent} />
            <p className="text-[12px] text-slate-500 dark:text-slate-400">{progress.done} of {progress.total} tasks done</p>
          </div>
        )}
      </header>

      <div role="tablist" aria-label="Project views" className="flex gap-1 border-b border-slate-200 dark:border-white/10">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium capitalize transition-colors ${tab === t ? 'border-[#7a54b8] text-slate-900 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {showFilters && (
        <FilterBar tasks={tasks.data} filters={filters} onChange={setFilters} members={members} memberName={memberName} />
      )}

      {tasks.error ? (
        <Failed error={tasks.error} />
      ) : tab === 'list' ? (
        <ListView tasks={visibleTasks} filtered={isFiltered(filters)} sections={sections.data} loading={tasks.loading} canEdit={canEdit} projectId={projectId} />
      ) : tab === 'board' ? (
        <BoardView tasks={visibleTasks} all={tasks.data} loading={tasks.loading} canEdit={canEdit} uid={uid} onOpen={openSheet} />
      ) : tab === 'milestones' ? (
        <MilestonesView projectId={projectId} manages={manages} />
      ) : tab === 'activity' ? (
        <ActivityView entries={activity.data.filter((a) => a.projectId === projectId)} loading={activity.loading} error={activity.error} />
      ) : (
        <SettingsView project={p} onDeleted={() => navigate(`/orgs/${orgId}/projects`)} />
      )}

      <TaskSheet
        task={openTask}
        project={p}
        tasks={tasks.data}
        sections={sections.data}
        onClose={closeSheet}
      />
    </div>
  );
}

/* ----------------------------------------------------------------- list */

function ListView({ tasks, filtered, sections, loading, canEdit, projectId }: { tasks: o.OrgTask[]; filtered: boolean; sections: o.Section[]; loading: boolean; canEdit: boolean; projectId: string }) {
  const { orgId, memberName } = useOrg();
  const c = useDataContext();
  const { pathname } = useLocation();
  const groups = useMemo(() => [
    { id: null as string | null, name: 'Tasks' },
    ...sections.map((s) => ({ id: s.id as string | null, name: s.name })),
  ], [sections]);
  const [title, setTitle] = useState('');
  const [sectionName, setSectionName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(friendly(e)); } finally { setBusy(false); }
  };

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || !title.trim()) return;
    await run(async () => {
      const id = await o.createTask(c, orgId, projectId, { title });
      await o.logActivity(c, orgId, { type: 'task.created', summary: `${memberName(c.uid)} added “${title.trim()}”`, actorName: memberName(c.uid), projectId, taskId: id });
      setTitle('');
    });
  };

  const addSection = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || !sectionName.trim()) return;
    await run(async () => { await o.upsertSection(c, orgId, projectId, { name: sectionName, order: Date.now() }); setSectionName(''); });
  };

  if (loading) return <LoadingRows rows={6} />;

  return (
    <div className="space-y-4">
      {canEdit && (
        <form onSubmit={addTask} className="flex flex-wrap gap-2" aria-label="Add a task">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task and press Enter" aria-label="New task title" maxLength={300} className={`${inputCls} flex-1`} />
          <button type="submit" disabled={busy || !title.trim()} className={btnPrimary}>Add task</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {filtered && tasks.length === 0 ? (
        <Panel>
          <EmptyState icon={Flag} title="No tasks match these filters" body="Change or clear the filters to see more tasks." />
        </Panel>
      ) : tasks.length === 0 && sections.length === 0 ? (
        <Panel>
          <EmptyState icon={Flag} title="No tasks yet" body={canEdit ? 'Add the first task above. Sections help group related work.' : 'Tasks assigned to you in this project appear here.'} />
        </Panel>
      ) : (
        groups.map((g) => {
          const rows = sortTasks(tasks.filter((t) => (t.sectionId ?? null) === g.id));
          if (g.id !== null && rows.length === 0 && !canEdit) return null;
          return (
            <Panel key={g.id ?? 'none'}>
              <PanelHeader
                title={`${g.name} · ${rows.length}`}
                action={canEdit && g.id !== null ? (
                  <button type="button" className="text-[12px] text-slate-500 hover:text-red-600" onClick={() => { if (window.confirm(`Delete the section “${g.name}”? Its tasks move to no section.`)) run(() => o.deleteSection(c!, orgId, projectId, g.id!)); }} aria-label={`Delete section ${g.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                ) : undefined}
              />
              {rows.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No tasks in this section.</p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-white/10">
                  {rows.map((t) => (
                    <TaskRow key={t.id} task={t} href={`${pathname}?task=${t.id}`} overdue={!!t.dueDate && t.status !== 'done' && t.dueDate < ymd()} />
                  ))}
                </ul>
              )}
            </Panel>
          );
        })
      )}

      {canEdit && (
        <form onSubmit={addSection} className="flex flex-wrap gap-2" aria-label="Add a section">
          <input value={sectionName} onChange={(e) => setSectionName(e.target.value)} placeholder="New section, for example Design" aria-label="New section name" maxLength={80} className={`${inputCls} max-w-xs`} />
          <button type="submit" disabled={busy || !sectionName.trim()} className={btnSecondary}>Add section</button>
        </form>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- board */

const COLUMN_STATUSES = o.TASK_STATUSES;

function BoardView({ tasks, all, loading, canEdit, uid, onOpen }: { tasks: o.OrgTask[]; all: o.OrgTask[]; loading: boolean; canEdit: boolean; uid: string; onOpen: (id: string) => void }) {
  const { orgId, memberName } = useOrg();
  const c = useDataContext();
  const [error, setError] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<o.OrgTaskStatus | null>(null);
  const byId = useMemo(() => new Map(all.map((t) => [t.id, t])), [all]);
  if (loading) return <LoadingRows rows={5} />;
  if (tasks.length === 0) return <Panel><EmptyState icon={Flag} title="Nothing on the board" body="Tasks appear in their status column as they are added. Clear the filters to see more." /></Panel>;

  // Dragging a card to a column is the same change as picking the status on the card. The rules decide who may make it.
  const move = async (task: o.OrgTask, status: o.OrgTaskStatus) => {
    setDragId(null);
    setOverStatus(null);
    if (task.status === status) return;
    if (status === 'done') {
      const blockers = openDependencies(task, byId);
      if (blockers.length > 0) {
        setError(`“${task.title}” depends on ${blockers.length} open task${blockers.length === 1 ? '' : 's'}. Finish them first.`);
        return;
      }
    }
    setError('');
    try {
      await o.updateTask(c!, orgId, task.projectId, task.id, { status }, canEdit);
      // Same activity the task sheet writes, so a card moved on the board shows in the project feed too.
      const entry = status === 'done'
        ? { type: 'task.completed', summary: `${task.title} was completed` }
        : { type: 'task.status', summary: `${task.title} is now ${STATUS_LABEL[status]}` };
      await o.logActivity(c!, orgId, { ...entry, actorName: memberName(uid), projectId: task.projectId, taskId: task.id });
    } catch (e) {
      setError(friendly(e));
    }
  };

  return (
    <div className="space-y-2">
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <p className="text-[12px] text-slate-500 dark:text-slate-400">Drag a card to another column to change its status, or use the status menu on the card.</p>
      <div className="grid gap-3 overflow-x-auto md:grid-cols-4">
        {COLUMN_STATUSES.map((status) => {
          const column = sortTasks(tasks.filter((t) => t.status === status));
          return (
            <section
              key={status}
              aria-label={`${STATUS_LABEL[status]} tasks`}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverStatus(status); } }}
              onDragLeave={() => setOverStatus((s) => (s === status ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                const task = tasks.find((x) => x.id === dragId);
                if (task) void move(task, status);
              }}
              className={`min-w-[220px] rounded-xl bg-slate-100/70 p-2.5 transition-shadow dark:bg-white/[0.03] ${overStatus === status ? 'ring-2 ring-[#7a54b8]/50' : ''}`}
            >
              <h3 className="mb-2 flex items-center justify-between px-1 text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {STATUS_LABEL[status]}<span>{column.length}</span>
              </h3>
              <ul className="space-y-2">
                {column.map((t) => {
                  const movable = canEdit || t.assigneeIds.includes(uid);
                  return (
                    <li
                      key={t.id}
                      draggable={movable}
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; setDragId(t.id); }}
                      onDragEnd={() => { setDragId(null); setOverStatus(null); }}
                      className={`rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-sm dark:border-white/10 dark:bg-[#12121a] ${movable ? 'cursor-grab active:cursor-grabbing' : ''} ${dragId === t.id ? 'opacity-50' : ''}`}
                    >
                      <button type="button" onClick={() => onOpen(t.id)} className="block w-full text-left font-medium text-slate-900 hover:text-[#5b3a94] dark:text-white dark:hover:text-[#c4a6ee]">{t.title}</button>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                        <PriorityBadge priority={t.priority} />
                        {t.dueDate && <span>{shortDate(t.dueDate)}</span>}
                        <span className="ml-auto flex -space-x-1.5">{t.assigneeIds.slice(0, 3).map((id) => <Avatar key={id} name={id} className="h-5 w-5 text-[9px] ring-2 ring-white dark:ring-[#12121a]" />)}</span>
                      </div>
                      {movable && (
                        <label className="mt-2 block">
                          <span className="sr-only">Status of {t.title}</span>
                          <select value={t.status} onChange={(e) => move(t, e.target.value as o.OrgTaskStatus)} className={`${select} h-8 text-[13px]`}>
                            {COLUMN_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                          </select>
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- filter bar */

function FilterBar({ tasks, filters, onChange, members, memberName }: {
  tasks: o.OrgTask[];
  filters: TaskFilters;
  onChange: (f: TaskFilters) => void;
  members: o.OrgMember[];
  memberName: (uid: string) => string;
}) {
  const labels = useMemo(() => allLabels(tasks), [tasks]);
  const set = (patch: Partial<TaskFilters>) => onChange({ ...filters, ...patch });
  return (
    <div role="search" aria-label="Filter tasks" className="flex flex-wrap items-center gap-2">
      <input
        type="search"
        value={filters.query}
        onChange={(e) => set({ query: e.target.value })}
        placeholder="Search tasks, descriptions and labels"
        aria-label="Search tasks"
        maxLength={200}
        className={`${inputCls} min-w-[220px] flex-1`}
      />
      <select aria-label="Filter by status" value={filters.status} onChange={(e) => set({ status: e.target.value as TaskFilters['status'] })} className={filterSelect}>
        <option value="all">Any status</option>
        {o.TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </select>
      <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => set({ priority: e.target.value as TaskFilters['priority'] })} className={filterSelect}>
        <option value="all">Any priority</option>
        {(Object.keys(PRIORITY_LABEL) as o.OrgPriority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
      </select>
      <select aria-label="Filter by assignee" value={filters.assignee} onChange={(e) => set({ assignee: e.target.value })} className={filterSelect}>
        <option value="any">Anyone</option>
        <option value="me">Assigned to me</option>
        <option value="none">Unassigned</option>
        {members.map((m) => <option key={m.uid} value={m.uid}>{memberName(m.uid)}</option>)}
      </select>
      {labels.length > 0 && (
        <select aria-label="Filter by label" value={filters.label} onChange={(e) => set({ label: e.target.value })} className={filterSelect}>
          <option value="all">Any label</option>
          {labels.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      )}
      {isFiltered(filters) && (
        <button type="button" onClick={() => onChange(EMPTY_TASK_FILTERS)} className={btnSecondary}>Clear filters</button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- activity */

function ActivityView({ entries, loading, error }: { entries: o.ActivityEntry[]; loading: boolean; error: Error | null }) {
  const { memberName } = useOrg();
  if (loading) return <LoadingRows rows={4} />;
  if (error) return <Failed error={error} />;
  if (entries.length === 0) {
    return <Panel><EmptyState icon={Flag} title="No activity yet" body="Changes to this project's tasks, members and settings appear here." /></Panel>;
  }
  return (
    <Panel>
      <ol className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Project activity">
        {entries.map((a) => (
          <li key={a.id} className="flex items-start gap-3 px-4 py-3 text-sm">
            <Avatar name={a.actorName || memberName(a.actorId)} className="h-6 w-6 text-[10px]" />
            <p className="min-w-0 flex-1 text-slate-800 dark:text-slate-200">{a.summary}</p>
            <time dateTime={a.createdAt} className="shrink-0 text-[12px] text-slate-500 dark:text-slate-400">{shortDate(a.createdAt)}</time>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/* ----------------------------------------------------------- milestones */

function MilestonesView({ projectId, manages }: { projectId: string; manages: boolean }) {
  const { orgId } = useOrg();
  const c = useDataContext();
  const milestones = useMilestones(orgId, projectId);
  const [name, setName] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState('');
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || !name.trim()) return;
    try {
      await o.upsertMilestone(c, orgId, projectId, { name, dueDate: due || null, done: false });
      setName('');
      setDue('');
      setError('');
    } catch (err) {
      setError(friendly(err));
    }
  };
  if (milestones.loading) return <LoadingRows rows={3} />;
  if (milestones.error) return <Failed error={milestones.error} />;
  return (
    <div className="space-y-4">
      {manages && (
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]" aria-label="Add a milestone">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Milestone, for example Beta release" aria-label="Milestone name" maxLength={120} className={inputCls} />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Milestone due date" className={inputCls} />
          <button type="submit" disabled={!name.trim()} className={btnPrimary}>Add milestone</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <Panel>
        {milestones.data.length === 0 ? (
          <EmptyState icon={Flag} title="No milestones" body="Milestones mark dates the project must reach, such as a beta or a launch." />
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-white/10">
            {milestones.data.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <input type="checkbox" checked={m.done} disabled={!manages} aria-label={`Done: ${m.name}`} onChange={(e) => c && o.upsertMilestone(c, orgId, projectId, { id: m.id, name: m.name, dueDate: m.dueDate, done: e.target.checked })} />
                <span className={`flex-1 ${m.done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>{m.name}</span>
                <span className="text-[12px] text-slate-500">{m.dueDate ? shortDate(m.dueDate) : 'No date'}</span>
                {manages && <button type="button" className="text-[12px] text-slate-500 hover:text-red-600" onClick={() => { if (window.confirm(`Delete milestone “${m.name}”?`) && c) o.deleteMilestone(c, orgId, projectId, m.id).catch((e) => setError(friendly(e))); }}>Remove</button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------- settings */

function SettingsView({ project, onDeleted }: { project: o.Project; onDeleted: () => void }) {
  const { orgId } = useOrg();
  const c = useDataContext();
  const [error, setError] = useState('');
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Panel className="p-5">
          <ProjectForm project={project} onDone={() => undefined} />
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel className="space-y-3 p-5">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">Delete project</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">Removes the project with its tasks, comments and time. This cannot be undone.</p>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:underline dark:text-red-400"
            onClick={async () => {
              if (!c || !window.confirm(`Delete “${project.name}” and everything in it?`)) return;
              try {
                await o.deleteProject(c, orgId, project.id);
                toast({ title: 'Project deleted' });
                onDeleted();
              } catch (e) {
                setError(friendly(e));
              }
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />Delete project
          </button>
        </Panel>
      </div>
    </div>
  );
}
