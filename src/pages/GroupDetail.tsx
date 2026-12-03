import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, ListChecks, LogOut, Plus, Search, Trash2 } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import TaskEditor from '@/components/tasks/TaskEditor';
import TeamInvitePanel from '@/components/groups/TeamInvitePanel';
import Nudge from '@/components/activation/Nudge';
import { EmptyState, ErrorNotice, Panel, PanelHeader, SkeletonRows, btnPrimary, btnSecondary, formatDue, inputCls, PRIORITY_STYLE } from '@/components/app/kit';
import { markLessonLearned } from '@/data/onboardingRepo';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useGroupMembers, useGroupTasksOf, useMyGroups } from '@/hooks/useGroups';
import {
  createGroupTask,
  deleteGroup,
  leaveGroup,
  resetJoinCode,
  saveEmailInvites,
  saveMyMemberName,
  setInviteLinkEnabled,
  updateGroupTask,
} from '@/data/groupsRepo';
import { db } from '@/lib/firebase';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { filterTeamTasks, memberStats, type TaskFilter } from '@/lib/teamPeople';
import type { Task } from '@/types/task';

type TeamTab = 'projects' | 'people';

const FILTERS: Array<{ id: TaskFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'To do' },
  { id: 'done', label: 'Done' },
];

/** One team: Projects (the shared tasks) and People (members, roles, and invites). */
const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { entitlement } = useEntitlement();
  const { handleError } = useUpgradeGate();
  const { groups, loading: groupsLoading } = useMyGroups();
  const members = useGroupMembers(groupId);
  const tasks = useGroupTasksOf(groupId);
  const [tab, setTab] = useState<TeamTab>('projects');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [editor, setEditor] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);

  const group = groups.find((g) => g.id === groupId);
  const isOwner = !!user && group?.ownerId === user.id;
  const ctx = { db, uid: user?.id ?? '' };

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    try { await fn(); } catch (e) { if (!handleError(e)) toast({ title: fail, description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
  };

  // Put my own name on my membership record once, so the others can see who I am.
  const myRecord = members.members.find((m) => m.userId === user?.id);
  useEffect(() => {
    if (!user || !groupId || !myRecord || myRecord.displayName || !user.displayName) return;
    void saveMyMemberName({ db, uid: user.id }, groupId, user.displayName);
  }, [user, groupId, myRecord]);

  const visible = useMemo(() => filterTeamTasks(tasks.tasks, query, filter), [tasks.tasks, query, filter]);
  const open = useMemo(() => visible.filter((t) => !t.isCompleted), [visible]);
  const done = useMemo(() => visible.filter((t) => t.isCompleted), [visible]);
  const openCount = useMemo(() => tasks.tasks.filter((t) => !t.isCompleted).length, [tasks.tasks]);

  // The owner is listed first; everyone else by join date.
  const people = useMemo(() => (
    [...members.members]
      .map((m) => (group && m.userId === group.ownerId ? { ...m, role: 'OWNER' as const } : m))
      .sort((a, b) => (a.role === 'OWNER' ? -1 : 0) - (b.role === 'OWNER' ? -1 : 0) || a.joinedAt.localeCompare(b.joinedAt))
  ), [members.members, group]);
  const stats = useMemo(() => memberStats(members.members, tasks.tasks, new Date()), [members.members, tasks.tasks]);

  const save = async (data: Partial<Task> & { title: string }) => {
    try {
      if (editor.task?.id) await updateGroupTask(ctx, groupId!, editor.task.id, data);
      else await createGroupTask(ctx, groupId!, data);
      setEditor((ed) => ({ ...ed, open: false })); // keep the task while the sheet fades out
    } catch (e) {
      if (handleError(e)) return setEditor((ed) => ({ ...ed, open: false }));
      throw e;
    }
  };

  const setLink = (on: boolean) => run(async () => {
    await setInviteLinkEnabled(ctx, groupId!, on);
    if (on) markLessonLearned(user?.id ?? '', 'l06');
    toast({ title: on ? 'Invite link is on' : 'Invite link is off' });
  }, 'Could not change the invite link');

  const resetCode = () => run(async () => {
    await resetJoinCode(ctx, groupId!);
    toast({ title: 'New invite code made', description: 'Share the new code with the people you invite.' });
  }, 'Could not reset the invite code');

  const saveEmails = (emails: string[]) => run(async () => {
    await saveEmailInvites(ctx, groupId!, emails);
    markLessonLearned(user?.id ?? '', 'l06');
    toast({ title: 'Invites saved', description: 'Email sending is not set up yet. Share the invite code for now.' });
  }, 'Could not save the invites');

  const Row = ({ t }: { t: Task }) => (
    <li className="flex items-center gap-1 border-b border-slate-100 last:border-0 dark:border-white/5">
      <button type="button" role="checkbox" aria-checked={!!t.isCompleted} aria-label={`${t.isCompleted ? 'Mark incomplete' : 'Mark complete'}: ${t.title}`} onClick={() => run(() => updateGroupTask(ctx, groupId!, t.id!, { isCompleted: !t.isCompleted, ...(t.isCompleted ? {} : { lastCompletedDate: new Date().toISOString() }) }), 'Could not update the task')} className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:text-[#7a54b8]">
        {t.isCompleted ? <CheckCircle2 className="h-5 w-5 text-[#2f9e97]" /> : <Circle className="h-5 w-5" />}
      </button>
      <button type="button" onClick={() => setEditor({ open: true, task: t })} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left">
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[15px] font-medium', t.isCompleted ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-slate-100')}>{t.title || 'Untitled task'}</span>
          <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{formatDue(t.dueDate) ?? 'No due date'}{t.subtasks?.length ? ` · ${t.subtasks.filter((s) => s.completed).length}/${t.subtasks.length} subtasks` : ''}</span>
        </span>
        {t.priorityLevel && t.priorityLevel !== 'none' && <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize', PRIORITY_STYLE[t.priorityLevel])}>{t.priorityLevel}</span>}
      </button>
    </li>
  );

  if (!groupsLoading && !group) {
    return (
      <AppLayout title="Group">
        <Panel><EmptyState icon={ListChecks} title="Group not found" body="It may have been deleted, or you are no longer a member." action={<Link to="/groups" className={btnSecondary}>Back to groups</Link>} /></Panel>
      </AppLayout>
    );
  }

  const addBtn = (
    <button type="button" className={btnPrimary} onClick={() => setEditor({ open: true, task: null })}>
      <Plus className="h-4 w-4" aria-hidden="true" /><span className="max-sm:sr-only">Add task</span>
    </button>
  );

  const filtersActive = query.trim() !== '' || filter !== 'all';

  return (
    <AppLayout title={group?.name ?? 'Group'} actions={addBtn}>
      <div className="space-y-6">
        <Link to="/groups" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> All groups</Link>

        {group && (
          <Panel className="p-4 sm:p-5">
            {group.description && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{group.description}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {members.members.length} {members.members.length === 1 ? 'person' : 'people'} · {openCount} open {openCount === 1 ? 'task' : 'tasks'}
              </p>
              <div className="ml-auto flex gap-2">
                {isOwner ? (
                  <button type="button" className={btnSecondary} onClick={() => setConfirm('delete')}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete group</button>
                ) : (
                  <button type="button" className={btnSecondary} onClick={() => setConfirm('leave')}><LogOut className="h-4 w-4" aria-hidden="true" /> Leave group</button>
                )}
              </div>
            </div>
          </Panel>
        )}

        <div role="tablist" aria-label="Team sections" className="flex gap-1 border-b border-slate-200 dark:border-white/10">
          {(['projects', 'people'] as const).map((id) => (
            <button
              key={id}
              id={`team-tab-${id}`}
              role="tab"
              type="button"
              aria-selected={tab === id}
              aria-controls={`team-panel-${id}`}
              onClick={() => setTab(id)}
              className={cn(
                '-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors',
                tab === id ? 'border-[#7a54b8] text-slate-900 dark:border-[#b79cff] dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              {id === 'projects' ? 'Projects' : 'People'}
            </button>
          ))}
        </div>

        {tab === 'projects' && (
          <div role="tabpanel" id="team-panel-projects" aria-labelledby="team-tab-projects" className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search team tasks</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search team tasks" className={cn(inputCls, 'pl-9')} data-testid="team-search" />
              </label>
              <div className="flex gap-1.5" role="group" aria-label="Show">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={cn('h-10 rounded-lg border px-3 text-sm font-medium', filter === f.id ? 'border-[#7a54b8] bg-[#7a54b8]/10 text-[#6d48b8] dark:text-[#b79cff]' : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5')}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {tasks.error ? (
              <ErrorNotice title="Could not load the group's tasks" body={tasks.error.message} />
            ) : tasks.loading ? (
              <Panel><SkeletonRows rows={3} /></Panel>
            ) : tasks.tasks.length === 0 ? (
              <Panel><EmptyState icon={ListChecks} title="No shared tasks yet" body="Add a task and everyone in the group sees it, here and in the app." action={addBtn} /></Panel>
            ) : visible.length === 0 ? (
              <Panel><EmptyState icon={Search} title="No tasks match" body="Try another word, or show all tasks." action={filtersActive ? <button type="button" className={btnSecondary} onClick={() => { setQuery(''); setFilter('all'); }}>Clear search</button> : undefined} /></Panel>
            ) : (
              <>
                {open.length > 0 && <Panel><PanelHeader title={`To do · ${open.length}`} /><ul>{open.map((t) => <Row key={t.id} t={t} />)}</ul></Panel>}
                {done.length > 0 && <Panel><PanelHeader title={`Completed · ${done.length}`} /><ul>{done.map((t) => <Row key={t.id} t={t} />)}</ul></Panel>}
              </>
            )}
          </div>
        )}

        {tab === 'people' && (
          <div role="tabpanel" id="team-panel-people" aria-labelledby="team-tab-people" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            {isOwner && !members.loading && members.members.length <= 1 && (
              <div className="lg:col-span-2">
                <Nudge
                  uid={user?.id ?? null}
                  nudgeKey={`team-invite:${groupId}`}
                  title="It is a little quiet in here"
                  body="Invite your teammates with the invite link or by email. The invite link is off until you turn it on."
                  action={
                    <button
                      type="button"
                      onClick={() => document.querySelector('[aria-labelledby="invite-link-heading"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="text-sm font-medium text-[var(--brand-purple)] hover:underline"
                    >
                      Go to invites
                    </button>
                  }
                />
              </div>
            )}
            <Panel>
              <PanelHeader title={`People${members.members.length ? ` · ${members.members.length}` : ''}`} />
              {members.loading ? <SkeletonRows rows={2} /> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-sm" data-testid="people-table">
                    <caption className="sr-only">People in this team, with their role and open tasks</caption>
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-white/5 dark:text-slate-400">
                        <th scope="col" className="px-4 py-2.5">Name</th>
                        <th scope="col" className="px-2 py-2.5">Role</th>
                        <th scope="col" className="px-2 py-2.5 text-right">Assigned</th>
                        <th scope="col" className="px-4 py-2.5 text-right">Overdue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.map((m) => {
                        const me = m.userId === user?.id;
                        const name = m.displayName || (me ? user?.displayName : '') || (m.role === 'OWNER' ? 'Group owner' : 'Member');
                        const s = stats.get(m.userId) ?? { assigned: 0, overdue: 0 };
                        return (
                          <tr key={m.userId} className="border-b border-slate-100 last:border-0 dark:border-white/5" data-testid="member-row">
                            <td className="px-4 py-3">
                              <span className="flex items-center gap-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
                                <span className="min-w-0 truncate font-medium text-slate-900 dark:text-slate-100">{name}{me && <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">(you)</span>}</span>
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">{m.role === 'OWNER' ? 'Owner' : 'Member'}</span>
                            </td>
                            <td className="px-2 py-3 text-right tabular-nums text-slate-700 dark:text-slate-200">{s.assigned}</td>
                            <td className={cn('px-4 py-3 text-right tabular-nums', s.overdue > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400')}>{s.overdue}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="border-t border-slate-100 px-4 py-3 text-[12px] text-slate-500 dark:border-white/5 dark:text-slate-400">Roles are owner and member for now. Only the owner can invite people or change the invite link.</p>
            </Panel>

            {group && (
              <TeamInvitePanel
                isOwner={isOwner}
                joinCode={group.joinCode}
                linkEnabled={group.inviteLinkEnabled}
                invitedEmails={group.invitedEmails}
                onSetLinkEnabled={setLink}
                onResetCode={resetCode}
                onSaveEmails={saveEmails}
              />
            )}
          </div>
        )}
      </div>

      <TaskEditor open={editor.open} task={editor.task} nextColorIndex={tasks.tasks.length % 12} isPro={entitlement.isPro} onClose={() => setEditor((ed) => ({ ...ed, open: false }))} onSave={save} />

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'delete' ? 'Delete this group?' : 'Leave this group?'}</AlertDialogTitle>
            <AlertDialogDescription>{confirm === 'delete' ? `"${group?.name}", its members and all its shared tasks will be deleted for everyone, on the web and in the app. This cannot be undone.` : `You will stop seeing "${group?.name}" and its tasks. You can rejoin with the invite code.`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const c = confirm; setConfirm(null); void run(async () => { if (c === 'delete') await deleteGroup(ctx, groupId!); else await leaveGroup(ctx, groupId!); navigate('/groups'); }, c === 'delete' ? 'Could not delete the group' : 'Could not leave the group'); }}>{confirm === 'delete' ? 'Delete group' : 'Leave group'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default GroupDetail;
