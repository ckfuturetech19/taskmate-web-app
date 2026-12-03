import { useState, type FormEvent } from 'react';
import { btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { useDataContext, useTeams } from '@/hooks/useOrgs';
import * as o from '@/data/orgsRepo';
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL } from '@/lib/orgLogic';
import { toast } from '@/hooks/use-toast';
import { useOrg } from './orgContext';
import { Field, select } from './shared';
import { friendly } from './format';

interface Props {
  /** Present when editing an existing project. */
  project?: o.Project;
  onDone: (projectId: string) => void;
  onCancel?: () => void;
}

/** Create or edit a project: name, status, priority, manager, team, members and dates. */
export default function ProjectForm({ project, onDone, onCancel }: Props) {
  const { orgId, members, memberName, uid } = useOrg();
  const c = useDataContext();
  const teamsList = useTeams(orgId).data;
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [status, setStatus] = useState<o.ProjectStatus>(project?.status ?? 'active');
  const [priority, setPriority] = useState<o.OrgPriority>(project?.priority ?? 'none');
  const [managerId, setManagerId] = useState(project?.managerId ?? '');
  const [teamId, setTeamId] = useState(project?.teamId ?? '');
  const [memberIds, setMemberIds] = useState<string[]>(project?.memberIds ?? []);
  const [startDate, setStartDate] = useState(project?.startDate ?? '');
  const [endDate, setEndDate] = useState(project?.endDate ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const managers = members.filter((m) => m.role === 'owner' || m.role === 'admin' || m.role === 'manager');
  const toggle = (uid2: string) => setMemberIds((ids) => (ids.includes(uid2) ? ids.filter((x) => x !== uid2) : [...ids, uid2]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    const input = {
      name,
      description,
      status,
      priority,
      managerId: managerId || null,
      teamId: teamId || null,
      memberIds,
      startDate: startDate || null,
      endDate: endDate || null,
    };
    try {
      if (project) {
        await o.updateProject(c, orgId, project.id, input);
        toast({ title: 'Project saved' });
        onDone(project.id);
      } else {
        const id = await o.createProject(c, orgId, input);
        await o.logActivity(c, orgId, { type: 'project.created', summary: `${memberName(uid)} created the project “${name.trim()}”`, actorName: memberName(uid), projectId: id });
        toast({ title: 'Project created' });
        onDone(id);
      }
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" aria-label={project ? 'Edit project' : 'New project'}>
      <Field id="p-name" text="Name">
        <input id="p-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Q1 launch" />
      </Field>
      <Field id="p-desc" text="Description">
        <textarea id="p-desc" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-100" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="p-status" text="Status">
          <select id="p-status" value={status} onChange={(e) => setStatus(e.target.value as o.ProjectStatus)} className={select}>
            {(Object.keys(PROJECT_STATUS_LABEL) as o.ProjectStatus[]).map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field id="p-priority" text="Priority">
          <select id="p-priority" value={priority} onChange={(e) => setPriority(e.target.value as o.OrgPriority)} className={select}>
            {(Object.keys(PRIORITY_LABEL) as o.OrgPriority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </select>
        </Field>
        <Field id="p-manager" text="Manager" hint="The manager edits the project and its tasks.">
          <select id="p-manager" value={managerId} onChange={(e) => setManagerId(e.target.value)} className={select}>
            <option value="">No manager</option>
            {managers.map((m) => <option key={m.uid} value={m.uid}>{memberName(m.uid)}</option>)}
          </select>
        </Field>
        <Field id="p-team" text="Team">
          <select id="p-team" value={teamId} onChange={(e) => setTeamId(e.target.value)} className={select}>
            <option value="">No team</option>
            {teamsList.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field id="p-start" text="Start date">
          <input id="p-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
        </Field>
        <Field id="p-end" text="End date">
          <input id="p-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Project members (guests see only projects they are in)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.filter((m) => m.role !== 'owner').map((m) => (
            <label key={m.uid} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-white/10">
              <input type="checkbox" checked={memberIds.includes(m.uid)} onChange={() => toggle(m.uid)} />
              <span className="truncate">{memberName(m.uid)}</span>
              <span className="ml-auto text-[11px] capitalize text-slate-500">{m.role}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>}
        <button type="submit" disabled={busy || !name.trim()} className={btnPrimary}>{busy ? 'Saving…' : project ? 'Save project' : 'Create project'}</button>
      </div>
    </form>
  );
}
