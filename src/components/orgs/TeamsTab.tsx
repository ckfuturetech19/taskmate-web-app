import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import * as o from '@/data/orgsRepo';
import { useDataContext, useDepartments, useTeams } from '@/hooks/useOrgs';
import { canCreateTeam } from '@/lib/orgLogic';
import { subdepartmentsOf, topLevelDepartments } from '@/lib/orgDepartments';
import DepartmentForm from './DepartmentForm';
import { useOrg } from './orgContext';
import { Avatar, Failed, Field, LoadingRows, select } from './shared';
import { friendly } from './format';

type DeptDialog = { mode: 'new'; parentId: string | null } | { mode: 'edit'; department: o.Department } | null;

/** Departments and teams. Teams are groups of people that projects can be linked to. */
export default function TeamsTab() {
  const { orgId, role, uid, members, memberName, manage } = useOrg();
  const c = useDataContext();
  const teams = useTeams(orgId);
  const departments = useDepartments(orgId);
  const [editing, setEditing] = useState<o.Team | 'new' | null>(null);
  const [deptDialog, setDeptDialog] = useState<DeptDialog>(null);
  const [error, setError] = useState('');
  const canTeam = canCreateTeam(role);

  const removeTeam = async (t: o.Team) => {
    if (!c || !window.confirm(`Delete the team “${t.name}”? Projects linked to it will no longer show that team.`)) return;
    try { await o.deleteTeam(c, orgId, t.id); } catch (e) { setError(friendly(e)); }
  };

  const removeDepartment = async (d: o.Department) => {
    if (!c || !window.confirm(`Delete the department “${d.name}”? Its teams stay, without a department.`)) return;
    try { await o.deleteDepartment(c, orgId, d.id); setError(''); } catch (e) { setError(friendly(e)); }
  };

  if (teams.loading || departments.loading) return <LoadingRows rows={5} />;
  if (teams.error || departments.error) return <Failed error={teams.error ?? departments.error} />;

  const deptById = new Map(departments.data.map((d) => [d.id, d]));

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel>
            <PanelHeader title="Teams" action={canTeam ? <button type="button" onClick={() => setEditing('new')} className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" />New team</button> : undefined} />
            {teams.data.length === 0 ? (
              <EmptyState icon={Users} title="No teams yet" body="A team is a group of people, with managers who look after it. Link a project to a team and its members can see the project." action={canTeam ? <button type="button" onClick={() => setEditing('new')} className={btnPrimary}>New team</button> : undefined} />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {teams.data.map((t) => {
                  const canEditTeam = manage || t.managerIds.includes(uid);
                  const dept = t.departmentId ? deptById.get(t.departmentId) : undefined;
                  return (
                    <li key={t.id} className="space-y-2 px-4 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white"><Link to={`/orgs/${orgId}/teams/${t.id}`} className="hover:underline">{t.name}</Link></h3>
                        {dept ? (
                          <Link to={`/orgs/${orgId}/departments/${dept.id}`} className="text-[12px] text-slate-500 hover:underline dark:text-slate-400">{dept.name}</Link>
                        ) : (
                          <span className="text-[12px] text-slate-500 dark:text-slate-400">No department</span>
                        )}
                        <span className="ml-auto flex gap-2">
                          {canEditTeam && <button type="button" onClick={() => setEditing(t)} className="inline-flex items-center gap-1 text-[13px] text-slate-600 hover:text-slate-900 dark:text-slate-300"><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>}
                          {manage && <button type="button" onClick={() => removeTeam(t)} className="inline-flex items-center gap-1 text-[13px] text-slate-600 hover:text-red-600 dark:text-slate-300"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button>}
                        </span>
                      </div>
                      {t.description && <p className="text-sm text-slate-600 dark:text-slate-300">{t.description}</p>}
                      <p className="text-[12px] text-slate-500 dark:text-slate-400">Managers: {t.managerIds.length ? t.managerIds.map((id) => memberName(id)).join(', ') : 'none'}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {t.memberIds.length === 0 && <span className="text-[12px] text-slate-400">No members yet</span>}
                        {t.memberIds.map((id) => (
                          <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pl-0.5 pr-2.5 text-[12px] dark:bg-white/10"><Avatar name={memberName(id)} className="h-5 w-5 text-[9px]" />{memberName(id)}</span>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel>
            <PanelHeader
              title="Departments"
              action={manage ? <button type="button" onClick={() => setDeptDialog({ mode: 'new', parentId: null })} className={btnSecondary}><Plus className="h-4 w-4" aria-hidden="true" />New</button> : undefined}
            />
            {departments.data.length === 0 ? (
              <EmptyState icon={Building2} title="No departments" body={manage ? 'Departments group teams, such as Engineering or Sales. A department can have subdepartments.' : 'Owners and admins create departments.'} />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {topLevelDepartments(departments.data).map((d) => {
                  const subs = subdepartmentsOf(departments.data, d.id);
                  return (
                    <li key={d.id}>
                      <DepartmentRow
                        orgId={orgId}
                        dept={d}
                        teamCount={teams.data.filter((t) => t.departmentId === d.id).length}
                        subCount={subs.length}
                        manage={manage}
                        onAddSub={() => setDeptDialog({ mode: 'new', parentId: d.id })}
                        onEdit={() => setDeptDialog({ mode: 'edit', department: d })}
                        onDelete={() => removeDepartment(d)}
                      />
                      {subs.length > 0 && (
                        <ul className="border-t border-slate-100 bg-slate-50/60 dark:border-white/5 dark:bg-white/[0.02]">
                          {subs.map((s) => (
                            <li key={s.id} className="pl-6">
                              <DepartmentRow
                                orgId={orgId}
                                dept={s}
                                teamCount={teams.data.filter((t) => t.departmentId === s.id).length}
                                subCount={0}
                                manage={manage}
                                onEdit={() => setDeptDialog({ mode: 'edit', department: s })}
                                onDelete={() => removeDepartment(s)}
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {manage && (
              <p className="border-t border-slate-200 px-4 py-3 text-[12px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                A subdepartment sits one level under a top-level department.
              </p>
            )}
          </Panel>
        </aside>
      </div>

      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogTitle className="text-lg font-semibold">{editing === 'new' ? 'New team' : 'Edit team'}</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">Managers can change the team and its members.</DialogDescription>
          {editing && (
            <TeamForm
              key={editing === 'new' ? 'new' : editing.id}
              team={editing === 'new' ? null : editing}
              departments={departments.data}
              members={members}
              memberName={memberName}
              canPickManagers={manage}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={deptDialog !== null} onOpenChange={(open) => { if (!open) setDeptDialog(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogTitle className="text-lg font-semibold">
            {deptDialog?.mode === 'edit' ? 'Edit department' : deptDialog?.mode === 'new' && deptDialog.parentId ? 'New subdepartment' : 'New department'}
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">Managers are shown on the department page.</DialogDescription>
          {deptDialog && (
            <DepartmentForm
              key={deptDialog.mode === 'edit' ? deptDialog.department.id : `new-${deptDialog.parentId ?? 'top'}`}
              department={deptDialog.mode === 'edit' ? deptDialog.department : null}
              parentId={deptDialog.mode === 'new' ? deptDialog.parentId : undefined}
              departments={departments.data}
              members={members}
              memberName={memberName}
              onDone={() => setDeptDialog(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DepartmentRow({ orgId, dept, teamCount, subCount, manage, onAddSub, onEdit, onDelete }: {
  orgId: string;
  dept: o.Department;
  teamCount: number;
  subCount: number;
  manage: boolean;
  /** Only top-level departments take subdepartments, so this is passed for those alone. */
  onAddSub?: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <Link to={`/orgs/${orgId}/departments/${dept.id}`} className="font-medium text-slate-900 hover:underline dark:text-white">{dept.name}</Link>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
          {teamCount} {teamCount === 1 ? 'team' : 'teams'}{subCount > 0 ? ` · ${subCount} ${subCount === 1 ? 'subdepartment' : 'subdepartments'}` : ''}
        </p>
      </div>
      {manage && (
        <>
          {onAddSub && <button type="button" aria-label={`Add a subdepartment under ${dept.name}`} onClick={onAddSub} className="text-slate-500 hover:text-slate-900 dark:hover:text-white"><Plus className="h-3.5 w-3.5" aria-hidden="true" /></button>}
          <button type="button" aria-label={`Edit department ${dept.name}`} onClick={onEdit} className="text-slate-500 hover:text-slate-900 dark:hover:text-white"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>
          <button type="button" aria-label={`Delete department ${dept.name}`} onClick={onDelete} className="text-slate-500 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </>
      )}
    </div>
  );
}

function TeamForm({ team, departments, members, memberName, canPickManagers, onDone }: {
  team: o.Team | null;
  departments: o.Department[];
  members: o.OrgMember[];
  memberName: (uid: string) => string;
  canPickManagers: boolean;
  onDone: () => void;
}) {
  const { orgId } = useOrg();
  const c = useDataContext();
  const [name, setName] = useState(team?.name ?? '');
  const [description, setDescription] = useState(team?.description ?? '');
  const [departmentId, setDepartmentId] = useState<string>(team?.departmentId ?? '');
  const [managerIds, setManagerIds] = useState<string[]>(team?.managerIds ?? []);
  const [memberIds, setMemberIds] = useState<string[]>(team?.memberIds ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const managerCandidates = members.filter((m) => m.role !== 'guest');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      if (team) {
        await o.updateTeam(c, orgId, team.id, {
          name,
          description,
          departmentId: departmentId || null,
          ...(canPickManagers ? { managerIds } : {}),
          memberIds,
        });
      } else {
        await o.createTeam(c, orgId, { name, description, departmentId: departmentId || null, managerIds, memberIds });
      }
      onDone();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" aria-label={team ? 'Edit team' : 'New team'}>
      <Field id="team-name" text="Name">
        <input id="team-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
      </Field>
      <Field id="team-desc" text="Description">
        <input id="team-desc" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
      </Field>
      <Field id="team-dept" text="Department">
        <select id="team-dept" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={select}>
          <option value="">No department</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.parentId ? `${departments.find((p) => p.id === d.parentId)?.name ?? ''} / ${d.name}` : d.name}</option>)}
        </select>
      </Field>
      {canPickManagers ? (
        <fieldset className="space-y-2">
          <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Managers</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {managerCandidates.map((m) => (
              <label key={m.uid} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-white/10">
                <input type="checkbox" checked={managerIds.includes(m.uid)} onChange={() => toggle(managerIds, setManagerIds, m.uid)} />
                <span className="truncate">{memberName(m.uid)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Managers: {managerIds.map((id) => memberName(id)).join(', ') || 'none'}</p>
      )}
      <fieldset className="space-y-2">
        <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Members</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.map((m) => (
            <label key={m.uid} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-white/10">
              <input type="checkbox" checked={memberIds.includes(m.uid)} onChange={() => toggle(memberIds, setMemberIds, m.uid)} />
              <span className="truncate">{memberName(m.uid)}</span>
              <span className="ml-auto text-[11px] capitalize text-slate-500">{m.role}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={btnSecondary}>Cancel</button>
        <button type="submit" disabled={busy || !name.trim()} className={btnPrimary}>{busy ? 'Saving…' : 'Save team'}</button>
      </div>
    </form>
  );
}
