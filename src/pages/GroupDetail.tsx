import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, Copy, ListChecks, LogOut, Plus, Trash2 } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import TaskEditor from '@/components/tasks/TaskEditor';
import { EmptyState, ErrorNotice, Panel, PanelHeader, SkeletonRows, btnPrimary, btnSecondary, formatDue, PRIORITY_STYLE } from '@/components/app/kit';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useGroupMembers, useGroupTasksOf, useMyGroups } from '@/hooks/useGroups';
import { createGroupTask, deleteGroup, leaveGroup, saveMyMemberName, updateGroupTask } from '@/data/groupsRepo';
import { db } from '@/lib/firebase';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/task';

const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { entitlement } = useEntitlement();
  const { gateFor, handleError } = useUpgradeGate();
  const { groups, loading: groupsLoading } = useMyGroups();
  const members = useGroupMembers(groupId);
  const tasks = useGroupTasksOf(groupId);
  const [editor, setEditor] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);
  const [copied, setCopied] = useState(false);

  const group = groups.find((g) => g.id === groupId);
  const canManage = entitlement.isPro;
  const isOwner = !!user && group?.ownerId === user.id;
  const ctx = { db, uid: user?.id ?? '' };
  const gate = () => gateFor('group.manage', { reason: entitlement.isUnverified ? 'unverified' : 'pro-only' });

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    try { await fn(); } catch (e) { if (!handleError(e)) toast({ title: fail, description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
  };

  // Put my own name on my membership record once, so the others can see who I am.
  const myRecord = members.members.find((m) => m.userId === user?.id);
  useEffect(() => {
    if (!user || !groupId || !myRecord || myRecord.displayName || !user.displayName) return;
    void saveMyMemberName({ db, uid: user.id }, groupId, user.displayName);
  }, [user, groupId, myRecord]);

  const open = useMemo(() => tasks.tasks.filter((t) => !t.isCompleted), [tasks.tasks]);
  const done = useMemo(() => tasks.tasks.filter((t) => t.isCompleted), [tasks.tasks]);

  const save = async (data: Partial<Task> & { title: string }) => {
    try {
      if (editor.task?.id) await updateGroupTask(ctx, groupId!, editor.task.id, data);
      else await createGroupTask(ctx, groupId!, data);
      setEditor({ open: false, task: null });
    } catch (e) {
      if (handleError(e)) return setEditor({ open: false, task: null });
      throw e;
    }
  };

  const copyCode = async () => {
    if (!group?.joinCode) return;
    try { await navigator.clipboard.writeText(group.joinCode); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  };

  const Row = ({ t }: { t: Task }) => (
    <li className="flex items-center gap-1 border-b border-slate-100 last:border-0 dark:border-white/5">
      {canManage ? (
        <button type="button" role="checkbox" aria-checked={!!t.isCompleted} aria-label={`${t.isCompleted ? 'Mark incomplete' : 'Mark complete'}: ${t.title}`} onClick={() => run(() => updateGroupTask(ctx, groupId!, t.id!, { isCompleted: !t.isCompleted, ...(t.isCompleted ? {} : { lastCompletedDate: new Date().toISOString() }) }), 'Could not update the task')} className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:text-[#7a54b8]">
          {t.isCompleted ? <CheckCircle2 className="h-5 w-5 text-[#2f9e97]" /> : <Circle className="h-5 w-5" />}
        </button>
      ) : (
        <span className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center text-slate-300 dark:text-slate-600" aria-hidden="true">{t.isCompleted ? <CheckCircle2 className="h-5 w-5 text-[#2f9e97]/70" /> : <Circle className="h-5 w-5" />}</span>
      )}
      <button type="button" onClick={() => (canManage ? setEditor({ open: true, task: t }) : gateFor('task.update', { reason: entitlement.isUnverified ? 'unverified' : 'pro-only' }))} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left">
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
    <button type="button" className={btnPrimary} onClick={() => (canManage ? setEditor({ open: true, task: null }) : gateFor('task.create', { reason: entitlement.isUnverified ? 'unverified' : 'pro-only' }))}>
      <Plus className="h-4 w-4" aria-hidden="true" /><span className="max-sm:sr-only">Add task</span>{!canManage && <span className="ml-0.5 rounded bg-white/20 px-1 text-[10px] font-bold tracking-wide max-sm:hidden">PRO</span>}
    </button>
  );

  return (
    <AppLayout title={group?.name ?? 'Group'} actions={addBtn}>
      <div className="space-y-6">
        <Link to="/groups" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> All groups</Link>

        {group && (
          <Panel className="p-4 sm:p-5">
            {group.description && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{group.description}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Invite code</p>
                <button type="button" onClick={copyCode} className="mt-1 inline-flex items-center gap-2 rounded-md font-mono text-[15px] tracking-[0.2em] text-slate-900 hover:text-[#7a54b8] dark:text-slate-100" aria-label={`Copy invite code ${group.joinCode}`} data-testid="join-code">
                  {group.joinCode || '—'} <Copy className="h-3.5 w-3.5" aria-hidden="true" /><span className="font-sans text-xs tracking-normal text-slate-500">{copied ? 'Copied' : ''}</span>
                </button>
              </div>
              <div className="ml-auto flex gap-2">
                {isOwner ? (
                  <button type="button" className={btnSecondary} onClick={() => (canManage ? setConfirm('delete') : gate())}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete group</button>
                ) : (
                  <button type="button" className={btnSecondary} onClick={() => (canManage ? setConfirm('leave') : gate())}><LogOut className="h-4 w-4" aria-hidden="true" /> Leave group</button>
                )}
              </div>
            </div>
          </Panel>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4">
            {tasks.error ? (
              <ErrorNotice title="Could not load the group's tasks" body={tasks.error.message} />
            ) : tasks.loading ? (
              <Panel><SkeletonRows rows={3} /></Panel>
            ) : tasks.tasks.length === 0 ? (
              <Panel><EmptyState icon={ListChecks} title="No shared tasks yet" body={canManage ? 'Add a task and everyone in the group sees it, here and in the app.' : 'Tasks added to this group in the Android app appear here.'} action={canManage ? addBtn : undefined} /></Panel>
            ) : (
              <>
                {open.length > 0 && <Panel><PanelHeader title={`To do · ${open.length}`} /><ul>{open.map((t) => <Row key={t.id} t={t} />)}</ul></Panel>}
                {done.length > 0 && <Panel><PanelHeader title={`Completed · ${done.length}`} /><ul>{done.map((t) => <Row key={t.id} t={t} />)}</ul></Panel>}
              </>
            )}
            {!canManage && !tasks.loading && tasks.tasks.length > 0 && <p className="text-[13px] text-slate-500 dark:text-slate-400">You are viewing this group. Changing shared tasks on the web is part of Pro; you can keep using the Android app.</p>}
          </div>

          <Panel>
            <PanelHeader title={`Members${members.members.length ? ` · ${members.members.length}` : ''}`} />
            {members.loading ? <SkeletonRows rows={2} /> : (
              <ul>
                {[...members.members].map((m) => (group && m.userId === group.ownerId ? { ...m, role: 'OWNER' as const } : m)).sort((a, b) => (a.role === 'OWNER' ? -1 : 0) - (b.role === 'OWNER' ? -1 : 0) || a.joinedAt.localeCompare(b.joinedAt)).map((m) => {
                  const me = m.userId === user?.id;
                  const name = m.displayName || (me ? user?.displayName : '') || (m.role === 'OWNER' ? 'Group owner' : 'Member');
                  const joined = m.joinedAt ? new Date(m.joinedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                  return (
                    <li key={m.userId} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-white/5" data-testid="member-row">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{name}{me && <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">(you)</span>}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{joined ? `Joined ${joined}` : 'Joined'}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">{m.role === 'OWNER' ? 'Owner' : 'Member'}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      {canManage && <TaskEditor open={editor.open} task={editor.task} nextColorIndex={tasks.tasks.length % 12} onClose={() => setEditor({ open: false, task: null })} onSave={save} />}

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
