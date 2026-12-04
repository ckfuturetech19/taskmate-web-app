import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Clock, ExternalLink, Paperclip, Pause, Play, Trash2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { storage } from '@/lib/firebase';
import { ATTACHMENT_TYPES, attachmentProblem, formatFileSize } from '@/lib/orgFiles';
import { cn } from '@/lib/utils';
import { useActiveTimer, useDataContext, useMyEntries, useTaskDetails, useTeams } from '@/hooks/useOrgs';
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  addDays,
  canEditProjectTasks,
  canManageProject,
  formatClock,
  formatMinutes,
  minutesSince,
  openDependencies,
  parseDuration,
  varianceLabel,
  ymd,
} from '@/lib/orgLogic';
import { toast } from '@/hooks/use-toast';
import { useOrg } from './orgContext';
import { useOrgPro } from './PlanNotes';
import { attachmentLimitBytes } from '@/lib/orgLimits';
import { Avatar, Field, PriorityBadge, select, StatusBadge } from './shared';
import { friendly, shortDate } from './format';
import { useNow } from './useNow';
import { repeatSummary, type RepeatFrequency } from '@/lib/orgRecurrence';
import { dayTotals, entryOvertime, overtimeDecision } from '@/lib/orgTime';

interface Props {
  task: o.OrgTask | null;
  project: o.Project;
  tasks: o.OrgTask[];
  sections: o.Section[];
  onClose: () => void;
}

/**
 * One task in full: fields, dependencies, subtasks, comments, links and time. Each control is only offered where
 * the rules allow it: staff and the project's managers edit everything; an assignee moves status and tracks time.
 */
export default function TaskSheet({ task, project, tasks, sections, onClose }: Props) {
  return (
    <Sheet open={!!task} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {task && <TaskBody key={task.id} task={task} project={project} tasks={tasks} sections={sections} onDeleted={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function TaskBody({ task, project, tasks, sections, onDeleted }: Omit<Props, 'onClose'> & { task: o.OrgTask; onDeleted: () => void }) {
  const { orgId, role, uid, staff, members, memberName, timeTrackingOn, policy } = useOrg();
  const pro = useOrgPro();
  const c = useDataContext();
  const manages = canManageProject(role, project, uid);
  const assignee = task.assigneeIds.includes(uid);
  const canEdit = canEditProjectTasks(role, project, uid);
  const canMove = canEdit || assignee;
  const creator = task.createdById === uid;
  const details = useTaskDetails(orgId, task.projectId, task.id, !manages);
  const timer = useActiveTimer();
  const now = useNow(timer ? 1000 : 0);
  // Your entries for the last 31 days: today's total sets the standard-day and overtime rules for a new timer, and a
  // manual entry on any of those days uses that day's total.
  const today = ymd(new Date(now));
  const myEntries = useMyEntries(orgId, addDays(today, -31), today, timeTrackingOn && canMove);
  const dayMinutesOn = (day: string) => myEntries.data.filter((e) => e.date === day).reduce((sum, e) => sum + e.minutes, 0);
  const todayTotals = dayTotals(dayMinutesOn(today), policy);
  const startDecision = overtimeDecision({ dayMinutes: todayTotals.tracked, role, policy });
  const teams = useTeams(orgId).data;
  const projectTeamName = teams.find((t) => t.id === project.teamId)?.name ?? null;

  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [estimate, setEstimate] = useState(task.estimateMinutes ? formatMinutes(task.estimateMinutes) : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setTitle(task.title); setDescription(task.description); }, [task.title, task.description]);

  const byId = new Map(tasks.map((t) => [t.id, t]));
  const blockers = openDependencies(task, byId).map((id) => byId.get(id)?.title ?? 'a task');

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast({ title: label, description: friendly(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const patch = (p: Partial<o.TaskInput>) => run('Could not save the task', () => o.updateTask(c!, orgId, task.projectId, task.id, p, canEdit));

  const setStatus = (status: o.OrgTaskStatus) => {
    if (status === 'done' && blockers.length > 0) {
      toast({ title: 'Finish the dependencies first', description: `Still open: ${blockers.join(', ')}.`, variant: 'destructive' });
      return;
    }
    const completing = status === 'done' && task.status !== 'done';
    const changed = status !== task.status;
    return run('Could not save the task', async () => {
      await o.updateTask(c!, orgId, task.projectId, task.id, { status }, canEdit);
      if (completing) {
        await o.logActivity(c!, orgId, { type: 'task.completed', summary: `${task.title} was completed`, actorName: memberName(uid), projectId: task.projectId, taskId: task.id });
      } else if (changed) {
        await o.logActivity(c!, orgId, { type: 'task.status', summary: `${task.title} is now ${STATUS_LABEL[status]}`, actorName: memberName(uid), projectId: task.projectId, taskId: task.id });
      }
    });
  };

  const toggleAssignee = (uid2: string) => {
    const next = task.assigneeIds.includes(uid2) ? task.assigneeIds.filter((x) => x !== uid2) : [...task.assigneeIds, uid2];
    return patch({ assigneeIds: next });
  };

  const toggleDependency = (id: string) => {
    const next = task.dependencyIds.includes(id) ? task.dependencyIds.filter((x) => x !== id) : [...task.dependencyIds, id];
    return patch({ dependencyIds: next });
  };

  const saveTitle = () => {
    if (canEdit && title.trim() && title.trim() !== task.title) patch({ title: title.trim() });
  };
  const saveDescription = () => {
    if (canEdit && description !== task.description) patch({ description });
  };
  const saveEstimate = () => {
    const minutes = estimate.trim() === '' ? 0 : parseDuration(estimate);
    if (minutes === null) {
      toast({ title: 'Estimate not understood', description: 'Try “1h 30m”, “90” or “2h”.', variant: 'destructive' });
      return;
    }
    if (minutes !== task.estimateMinutes) patch({ estimateMinutes: minutes });
  };

  const variance = varianceLabel(task.estimateMinutes, task.actualMinutes);
  const runningHere = timer && timer.taskId === task.id ? timer : null;
  const runningElsewhere = timer && timer.taskId !== task.id ? timer : null;

  return (
    <div className="space-y-6 pb-8">
      <SheetHeader className="space-y-1 text-left">
        <SheetTitle className="sr-only">Task: {task.title}</SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
          <StatusBadge status={task.status} />
          <PriorityBadge priority={task.priority} />
          <span>Created by {memberName(task.createdById)}</span>
        </SheetDescription>
      </SheetHeader>

      <section aria-label="Details" className="space-y-4">
        {canEdit ? (
          <Field id="t-title" text="Title">
            <input id="t-title" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} className={inputCls} />
          </Field>
        ) : (
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{task.title}</h3>
        )}

        <Field id="t-desc" text="Description">
          <textarea id="t-desc" rows={4} value={description} disabled={!canEdit} maxLength={5000} onChange={(e) => setDescription(e.target.value)} onBlur={saveDescription} className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 disabled:opacity-70 dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-100" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="t-status" text="Status">
            <select id="t-status" value={task.status} disabled={!canMove || busy} onChange={(e) => setStatus(e.target.value as o.OrgTaskStatus)} className={select}>
              {o.TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field id="t-priority" text="Priority">
            <select id="t-priority" value={task.priority} disabled={!canEdit} onChange={(e) => patch({ priority: e.target.value as o.OrgPriority })} className={select}>
              {(Object.keys(PRIORITY_LABEL) as o.OrgPriority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
            </select>
          </Field>
          <Field id="t-section" text="Section">
            <select id="t-section" value={task.sectionId ?? ''} disabled={!canEdit} onChange={(e) => patch({ sectionId: e.target.value || null })} className={select}>
              <option value="">No section</option>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field id="t-due" text="Due date">
            <input id="t-due" type="date" value={task.dueDate ?? ''} disabled={!canEdit} onChange={(e) => patch({ dueDate: e.target.value || null })} className={inputCls} />
          </Field>
          <Field id="t-start" text="Start date">
            <input id="t-start" type="date" value={task.startDate ?? ''} disabled={!canEdit} onChange={(e) => patch({ startDate: e.target.value || null })} className={inputCls} />
          </Field>
          <Field
            id="t-repeat"
            text="Repeat"
            hint={task.repeat ? `${repeatSummary(task.repeat)}. Finishing this task creates the next one on its next due date.` : 'A repeating task needs a due date. Finishing it creates the next occurrence.'}
          >
            <div className="flex items-center gap-2">
              <select
                id="t-repeat"
                value={task.repeat?.frequency ?? 'none'}
                disabled={!canEdit || busy}
                onChange={(e) => {
                  const frequency = e.target.value as RepeatFrequency | 'none';
                  patch({ repeat: frequency === 'none' ? null : { frequency, interval: task.repeat?.interval ?? 1 } });
                }}
                className={cn(select, task.repeat && 'w-40 shrink-0')}
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              {task.repeat && (
                <>
                  <label htmlFor="t-repeat-every" className="shrink-0 text-sm text-slate-500 dark:text-slate-400">every</label>
                  <input
                    id="t-repeat-every"
                    type="number"
                    min={1}
                    max={12}
                    key={`${task.id}-${task.repeat.interval}`}
                    defaultValue={task.repeat.interval}
                    disabled={!canEdit || busy}
                    onBlur={(e) => {
                      const interval = Number(e.target.value);
                      if (task.repeat && interval !== task.repeat.interval) patch({ repeat: { frequency: task.repeat.frequency, interval } });
                    }}
                    className={cn(inputCls, 'w-20')}
                  />
                  <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">
                    {task.repeat.frequency === 'daily' ? 'days' : task.repeat.frequency === 'weekly' ? 'weeks' : 'months'}
                  </span>
                </>
              )}
            </div>
          </Field>
          <Field id="t-est" text="Estimate" hint="For example 1h 30m, 90 or 2h. Actual time comes from the timer and manual entries.">
            <input id="t-est" value={estimate} disabled={!canMove} onChange={(e) => setEstimate(e.target.value)} onBlur={saveEstimate} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} placeholder="e.g. 2h" className={inputCls} />
          </Field>
          <Field id="t-team" text="Assigning team" hint="Leave this on the project's team unless another team does this task.">
            <select id="t-team" value={task.teamId ?? ''} disabled={!canEdit || busy} onChange={(e) => patch({ teamId: e.target.value || null })} className={select}>
              <option value="">{projectTeamName ? `Project team (${projectTeamName})` : 'Project team (none)'}</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Labels</legend>
          <LabelsEditor labels={task.labels} canEdit={canEdit} disabled={busy} onChange={(labels) => patch({ labels })} />
        </fieldset>

        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-[13px] dark:bg-white/[0.03]">
          <dt className="text-slate-500 dark:text-slate-400">Actual</dt>
          <dd className="font-medium text-slate-900 dark:text-white">{formatMinutes(task.actualMinutes)}</dd>
          <dt className="text-slate-500 dark:text-slate-400">Against estimate</dt>
          <dd className={variance.tone === 'over' ? 'font-medium text-red-600 dark:text-red-400' : variance.tone === 'under' ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'font-medium text-slate-900 dark:text-white'}>{variance.text}</dd>
          <dt className="text-slate-500 dark:text-slate-400">Completed</dt>
          <dd className="text-slate-900 dark:text-white">{task.completedAt ? `${shortDate(task.completedAt)} by ${memberName(task.completedById ?? '')}` : '—'}</dd>
        </dl>

        <fieldset className="space-y-2">
          <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Assignees</legend>
          {canEdit ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {members.map((m) => (
                <label key={m.uid} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-white/10">
                  <input type="checkbox" checked={task.assigneeIds.includes(m.uid)} onChange={() => toggleAssignee(m.uid)} disabled={busy} />
                  <span className="truncate">{memberName(m.uid)}</span>
                </label>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {task.assigneeIds.length === 0 && <p className="text-sm text-slate-500">No one is assigned.</p>}
              {task.assigneeIds.map((id) => (
                <span key={id} className="flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-1 pr-3 text-[13px] dark:bg-white/10"><Avatar name={memberName(id)} className="h-5 w-5 text-[9px]" />{memberName(id)}</span>
              ))}
            </div>
          )}
        </fieldset>

        {canEdit && tasks.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Depends on</legend>
            <div className="grid gap-1.5">
              {tasks.filter((t) => t.id !== task.id).map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={task.dependencyIds.includes(t.id)} onChange={() => toggleDependency(t.id)} />
                  <span className={t.status === 'done' ? 'text-slate-400 line-through' : ''}>{t.title}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {!canEdit && task.dependencyIds.length > 0 && (
          <p className="text-[13px] text-slate-600 dark:text-slate-300">Depends on {task.dependencyIds.length} task(s){blockers.length ? `, still open: ${blockers.join(', ')}` : ''}.</p>
        )}
      </section>

      <Section title="Subtasks" count={details.subs.data.length}>
        <ul className="space-y-1.5">
          {details.subs.data.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={s.done} disabled={!canMove} onChange={(e) => run('Could not update the subtask', () => o.setSubtaskDone(c!, orgId, task.projectId, task.id, s.id, e.target.checked))} aria-label={`Done: ${s.title}`} />
              <span className={s.done ? 'flex-1 text-slate-400 line-through' : 'flex-1'}>{s.title}</span>
              {canMove && <button type="button" onClick={() => run('Could not delete the subtask', () => o.deleteSubtask(c!, orgId, task.projectId, task.id, s.id))} className="text-[12px] text-slate-500 hover:text-red-600" aria-label={`Delete subtask ${s.title}`}>Remove</button>}
            </li>
          ))}
        </ul>
        {canMove && <InlineAdd placeholder="Add a subtask" label="Add subtask" disabled={busy} onAdd={(text) => run('Could not add the subtask', () => o.addSubtask(c!, orgId, task.projectId, task.id, text))} />}
      </Section>

      <Section title="Comments" count={details.comments.data.length}>
        <ul className="space-y-3">
          {details.comments.data.map((cm) => (
            <CommentItem key={cm.id} comment={cm} orgId={orgId} projectId={task.projectId} taskId={task.id} canDelete={manages || cm.authorId === uid} onError={(e) => toast({ title: 'Could not update the comment', description: friendly(e), variant: 'destructive' })} />
          ))}
        </ul>
        <InlineAdd placeholder="Write a comment" label="Post comment" multiline disabled={busy} onAdd={(text) => run('Could not post the comment', () => o.addComment(c!, orgId, task.projectId, task.id, text))} />
      </Section>

      <Section title="Files and links" count={details.links.data.length}>
        <ul className="space-y-1.5">
          {details.links.data.map((l) => (
            <li key={l.id} className="flex items-center gap-2 text-sm">
              {l.kind === 'file' ? (
                <>
                  <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <button type="button" onClick={() => run('Could not download the file', () => saveFile(l))} className="flex-1 truncate text-left text-[#5b3a94] hover:underline dark:text-[#c4a6ee]" aria-label={`Download ${l.name}`}>{l.name}</button>
                  <span className="shrink-0 text-[12px] text-slate-500">{formatFileSize(l.size)}</span>
                </>
              ) : (
                <>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex-1 truncate text-[#5b3a94] hover:underline dark:text-[#c4a6ee]">{l.name}</a>
                </>
              )}
              {(manages || l.createdById === uid) && (
                <button type="button" onClick={() => run('Could not remove it', () => o.deleteAttachment(c!, storage, orgId, task.projectId, task.id, l))} className="text-[12px] text-slate-500 hover:text-red-600" aria-label={`${l.kind === 'file' ? 'Remove file' : 'Remove link'} ${l.name}`}>Remove</button>
              )}
            </li>
          ))}
        </ul>
        {canMove && (
          <div className="space-y-3">
            <LinkAdd disabled={busy} onAdd={(name, url) => run('Could not add the link', () => o.addAttachmentLink(c!, orgId, task.projectId, task.id, { name, url }))} />
            <FileAdd disabled={busy} limitBytes={attachmentLimitBytes(pro)} onPick={(file) => run('Could not attach the file', () => o.addAttachmentFile(c!, storage, orgId, task.projectId, task.id, file, attachmentLimitBytes(pro)))} />
          </div>
        )}
      </Section>

      {timeTrackingOn ? (
        <Section title="Time" count={details.time.data.length}>
          {canMove ? (
            <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-white/10">
              {runningHere ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Clock className="h-4 w-4 text-[#7a54b8]" aria-hidden="true" />
                  <p className="font-mono text-lg tabular-nums text-slate-900 dark:text-white" aria-live="off" aria-label="Running timer">{formatClock(now - new Date(runningHere.startedAt).getTime())}</p>
                  <button type="button" disabled={busy} onClick={() => run('Could not stop the timer', () => o.stopTimer(c!, runningHere, runningHere.startedAt))} className={btnPrimary}><Pause className="h-4 w-4" aria-hidden="true" />Stop</button>
                </div>
              ) : runningElsewhere ? (
                <p className="text-[13px] text-slate-600 dark:text-slate-300">You have a timer running on another task ({minutesSince(runningElsewhere.startedAt, now)} min so far). Stop it first.</p>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {formatMinutes(todayTotals.tracked)} today · {formatMinutes(todayTotals.remaining)} left in your {formatMinutes(policy.standardDayMinutes)} day{todayTotals.overtime > 0 ? ` · ${formatMinutes(todayTotals.overtime)} overtime` : ''}
                  </p>
                  {startDecision.ok === false && <p className="text-[13px] text-amber-700 dark:text-amber-300">{startDecision.reason}</p>}
                  <button
                    type="button"
                    disabled={busy || startDecision.ok === false}
                    onClick={() => run('Could not start the timer', () => o.startTimer(c!, orgId, task.projectId, task.id, { date: today, overtime: startDecision.ok === true && startDecision.overtime }))}
                    className={btnSecondary}
                  ><Play className="h-4 w-4" aria-hidden="true" />Start timer</button>
                </div>
              )}
              <ManualTime disabled={busy} onAdd={(minutes, date, note) => run('Could not add the time', async () => {
                const decision = entryOvertime({ priorMinutes: dayMinutesOn(date), entryMinutes: minutes, role, policy });
                if (decision.ok === false) throw new Error(decision.reason);
                await o.addManualTime(c!, orgId, task.projectId, task.id, { minutes, date, note, overtime: decision.overtime });
              })} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">Only people assigned to this task can track time on it.</p>
          )}
          <ul className="divide-y divide-slate-200 dark:divide-white/10">
            {details.time.data.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 text-slate-700 dark:text-slate-300">{memberName(e.userId)}{e.note ? <span className="text-slate-500"> · {e.note}</span> : null}</span>
                <span className="tabular-nums text-slate-900 dark:text-white">{formatMinutes(e.minutes)}</span>
                <span className="text-[12px] text-slate-500">{shortDate(e.startedAt)}</span>
                {(e.userId === uid || manages) && e.endedAt && (
                  <button type="button" onClick={() => run('Could not delete the entry', () => o.deleteTimeEntry(c!, orgId, task.projectId, task.id, e))} className="text-[12px] text-slate-500 hover:text-red-600" aria-label={`Delete time entry of ${formatMinutes(e.minutes)}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ) : (
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Time tracking is off for this organization.</p>
      )}

      {(manages || (creator && staff)) && (
        <div className="border-t border-slate-200 pt-4 dark:border-white/10">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('Delete this task? Its comments, subtasks and time entries are removed with it.')) return;
              run('Could not delete the task', async () => { await o.deleteTask(c!, orgId, task.projectId, task.id); onDeleted(); });
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:underline dark:text-red-400"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />Delete task
          </button>
        </div>
      )}
    </div>
  );
}

const MAX_LABELS = 20;

/** Labels on a task: chips to remove, and a box to add one. Only people who can edit the task see the controls. */
function LabelsEditor({ labels, canEdit, disabled, onChange }: { labels: string[]; canEdit: boolean; disabled?: boolean; onChange: (labels: string[]) => unknown }) {
  const [text, setText] = useState('');
  const full = labels.length >= MAX_LABELS;
  const add = (e: FormEvent) => {
    e.preventDefault();
    const next = text.trim();
    if (!next || full) return;
    if (!labels.some((l) => l.toLowerCase() === next.toLowerCase())) onChange([...labels, next]);
    setText('');
  };
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5" aria-label="Labels">
        {labels.length === 0 && <li className="text-[13px] text-slate-500 dark:text-slate-400">No labels</li>}
        {labels.map((l) => (
          <li key={l} className="flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-1 text-[12px] text-slate-700 dark:bg-white/10 dark:text-slate-200">
            {l}
            {canEdit && (
              <button type="button" disabled={disabled} onClick={() => onChange(labels.filter((x) => x !== l))} aria-label={`Remove label ${l}`} className="rounded-full px-1.5 text-slate-500 hover:bg-slate-200 hover:text-red-600 dark:hover:bg-white/10">×</button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form onSubmit={add} aria-label="Add label" className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={full ? `Up to ${MAX_LABELS} labels` : 'Add a label, for example design'} aria-label="New label" maxLength={40} disabled={full || disabled} className={inputCls} />
          <button type="submit" disabled={disabled || full || !text.trim()} className={btnSecondary}>Add label</button>
        </form>
      )}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h4 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {title}
        <span className="rounded-full bg-slate-100 px-1.5 text-[11px] normal-case tracking-normal dark:bg-white/10">{count}</span>
      </h4>
      {children}
    </section>
  );
}

function InlineAdd({ placeholder, label, multiline, disabled, onAdd }: { placeholder: string; label: string; multiline?: boolean; disabled?: boolean; onAdd: (text: string) => unknown }) {
  const [text, setText] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await onAdd(text);
    setText('');
  };
  return (
    <form onSubmit={submit} className="flex items-start gap-2" aria-label={label}>
      {multiline ? (
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={4000} className="min-h-[64px] flex-1 rounded-lg border border-slate-300 bg-white p-2.5 text-sm outline-none focus:border-[#7a54b8] dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-100" />
      ) : (
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={300} className={inputCls} />
      )}
      <button type="submit" disabled={disabled || !text.trim()} className={btnSecondary}>{label.split(' ')[0] === 'Post' ? 'Post' : 'Add'}</button>
    </form>
  );
}

/** Saves a task file to the device. The bytes come through Storage, so the rules are checked on every download. */
async function saveFile(att: o.Attachment) {
  const blob = await o.readAttachmentFile(storage, att);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = att.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Picks a file for a task. The type and size are checked here first; the upload is checked again by Storage. */
function FileAdd({ disabled, onPick, limitBytes }: { disabled?: boolean; onPick: (file: File) => unknown; limitBytes: number }) {
  const [problem, setProblem] = useState('');
  return (
    <div className="space-y-1">
      <label className={cn(btnSecondary, 'inline-flex cursor-pointer items-center gap-2', disabled && 'pointer-events-none opacity-60')}>
        <Paperclip className="h-4 w-4" aria-hidden="true" />
        Attach a file
        <input
          type="file"
          className="sr-only"
          accept={Object.keys(ATTACHMENT_TYPES).join(',')}
          disabled={disabled}
          aria-label="Attach a file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const reason = attachmentProblem(file, limitBytes);
            setProblem(reason ?? '');
            if (!reason) void onPick(file);
          }}
        />
      </label>
      <p className="text-[12px] text-slate-500 dark:text-slate-400">Up to {Math.round(limitBytes / (1024 * 1024))} MB: PDF, image, Word, Excel, PowerPoint, text or CSV.</p>
      {problem && <p role="alert" className="text-[12px] text-[#c02650] dark:text-[#ff8aa0]">{problem}</p>}
    </div>
  );
}

function LinkAdd({ disabled, onAdd }: { disabled?: boolean; onAdd: (name: string, url: string) => unknown }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    await onAdd(name, url);
    setName('');
    setUrl('');
  };
  return (
    <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]" aria-label="Add link">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Link name" className={inputCls} />
      <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-label="Link address" type="url" className={inputCls} />
      <button type="submit" disabled={disabled || !url.trim()} className={btnSecondary}>Add link</button>
    </form>
  );
}

function ManualTime({ disabled, onAdd }: { disabled?: boolean; onAdd: (minutes: number, date: string, note: string) => unknown }) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(ymd());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const minutes = parseDuration(amount);
    if (!minutes) { setError('Enter a time such as 45m, 1h 30m or 90.'); return; }
    setError('');
    await onAdd(minutes, date, note);
    setAmount('');
    setNote('');
  };
  return (
    <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]" aria-label="Add time manually">
      <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1h 30m" aria-label="Time worked" className={inputCls} />
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date worked" className={inputCls} />
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you do? (optional)" aria-label="Note" maxLength={500} className={inputCls} />
      <button type="submit" disabled={disabled} className={btnSecondary}>Add time</button>
      {error && <p role="alert" className="text-[12px] text-red-600 sm:col-span-4">{error}</p>}
    </form>
  );
}

function CommentItem({ comment, orgId, projectId, taskId, canDelete, onError }: { comment: o.TaskComment; orgId: string; projectId: string; taskId: string; canDelete: boolean; onError: (e: unknown) => void }) {
  const { memberName, uid } = useOrg();
  const c = useDataContext();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(comment.body);
  const mine = comment.authorId === uid;
  return (
    <li className="rounded-lg border border-slate-200 p-3 text-sm dark:border-white/10">
      <div className="mb-1 flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
        <Avatar name={memberName(comment.authorId)} className="h-5 w-5 text-[9px]" />
        <span className="font-medium text-slate-700 dark:text-slate-300">{memberName(comment.authorId)}</span>
        <span>{shortDate(comment.createdAt)}{comment.editedAt ? ' · edited' : ''}</span>
        <span className="ml-auto flex gap-2">
          {mine && !editing && <button type="button" className="hover:text-slate-800 dark:hover:text-slate-200" onClick={() => { setBody(comment.body); setEditing(true); }}>Edit</button>}
          {canDelete && !editing && <button type="button" className="hover:text-red-600" onClick={() => { if (window.confirm('Delete this comment?')) o.deleteComment(c!, orgId, projectId, taskId, comment.id).catch(onError); }}>Delete</button>}
        </span>
      </div>
      {editing ? (
        <div className="space-y-2">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} className="w-full rounded-lg border border-slate-300 p-2 text-sm dark:border-white/15 dark:bg-white/[0.03]" aria-label="Edit comment" />
          <div className="flex gap-2">
            <button type="button" className={btnPrimary} onClick={() => o.editComment(c!, orgId, projectId, taskId, comment.id, body).then(() => setEditing(false)).catch(onError)}><Check className="h-4 w-4" aria-hidden="true" />Save</button>
            <button type="button" className={btnSecondary} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">{comment.body}</p>
      )}
    </li>
  );
}
