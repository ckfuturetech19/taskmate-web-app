import { useState, type ComponentType, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import * as hr from '@/data/orgsHr';
import { useBranches, useDataContext, useDepartments, useDesignations, useEmployees } from '@/hooks/useOrgs';
import { departmentLabel } from '@/lib/orgDepartments';
import { EMPLOYEE_STATUS_LABEL, type EmployeeStatus } from '@/lib/orgEmployees';
import { friendly } from './format';
import { useOrg } from './orgContext';
import { Avatar, Failed, LoadingRows, label as labelCls } from './shared';

type StatusFilter = EmployeeStatus | 'all';

/**
 * The employee directory: everyone in the organization (guests are not employees) with their employee details.
 * Staff read it. Owners and admins also keep the designations and branches that employee records use.
 */
export default function DirectoryPage() {
  const { orgId, manage, members, memberName } = useOrg();
  const c = useDataContext();
  const employees = useEmployees(orgId, true);
  const departments = useDepartments(orgId);
  const designations = useDesignations(orgId);
  const branches = useBranches(orgId);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState('');

  if (employees.loading || departments.loading || designations.loading || branches.loading) return <LoadingRows rows={6} />;
  const failed = employees.error ?? departments.error ?? designations.error ?? branches.error;
  if (failed) return <Failed error={failed} />;

  const byUid = new Map(employees.data.map((e) => [e.uid, e] as const));
  const nameOf = (id: string | null, list: Array<{ id: string; name: string }>) => list.find((x) => x.id === id)?.name ?? '';
  const needle = search.trim().toLowerCase();

  const rows = members
    .filter((m) => m.role !== 'guest')
    .map((m) => ({ member: m, emp: byUid.get(m.uid) ?? null, name: memberName(m.uid) }))
    .filter((r) => {
      // A member without a record yet counts as active: they are in the organization.
      const current: EmployeeStatus = r.emp?.status ?? 'active';
      if (status !== 'all' && current !== status) return false;
      if (department === 'none' && r.emp?.departmentId) return false;
      if (department && department !== 'none' && r.emp?.departmentId !== department) return false;
      if (needle && !r.name.toLowerCase().includes(needle) && !(r.emp?.code ?? '').toLowerCase().includes(needle)) return false;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const activeCount = members.filter((m) => m.role !== 'guest' && (byUid.get(m.uid)?.status ?? 'active') === 'active').length;
  const withoutRecord = members.filter((m) => m.role !== 'guest' && !byUid.has(m.uid)).length;

  const removeDesignation = async (id: string) => {
    if (!c || !window.confirm('Remove this designation? People who have it will show none.')) return;
    setError('');
    try { await hr.deleteDesignation(c, orgId, id); } catch (e) { setError(friendly(e)); }
  };
  const removeBranch = async (id: string) => {
    if (!c || !window.confirm('Remove this branch? People based there will show none.')) return;
    setError('');
    try { await hr.deleteBranch(c, orgId, id); } catch (e) { setError(friendly(e)); }
  };

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel>
            <PanelHeader
              title={`Employees · ${activeCount} active${withoutRecord ? `, ${withoutRecord} of them without an employee record` : ''}`}
              action={<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or code" aria-label="Search employees" className={`${inputCls} h-9 max-w-[180px]`} />}
            />
            <div className="grid gap-2 border-b border-slate-200 px-4 py-3 sm:grid-cols-2 dark:border-white/10">
              <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={inputCls}>
                <option value="active">Active</option>
                <option value="exited">Exited</option>
                <option value="all">Everyone</option>
              </select>
              <select aria-label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} className={inputCls}>
                <option value="">All departments</option>
                <option value="none">No department</option>
                {departments.data.map((d) => <option key={d.id} value={d.id}>{departmentLabel(departments.data, d.id)}</option>)}
              </select>
            </div>
            {rows.length === 0 ? (
              <EmptyState icon={Users} title="No one matches" body="Change the filters, or add people to the organization first." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Employees">
                {rows.map(({ member, emp, name }) => (
                  <li key={member.uid}>
                    <Link to={`/orgs/${orgId}/directory/${member.uid}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5">
                      <Avatar name={name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-slate-900 dark:text-white">{name}</p>
                        <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                          {emp ? emp.code : 'No employee record yet'}
                          {emp?.designationId ? ` · ${nameOf(emp.designationId, designations.data)}` : ''}
                          {emp?.departmentId ? ` · ${departmentLabel(departments.data, emp.departmentId)}` : ''}
                        </p>
                      </div>
                      {emp && (
                        <span className="text-[12px] text-slate-500 dark:text-slate-400">
                          {emp.reportingManagerId ? `Reports to ${memberName(emp.reportingManagerId)}` : 'No manager'}
                        </span>
                      )}
                      {emp?.status === 'exited' && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-300">{EMPLOYEE_STATUS_LABEL.exited}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {manage && (
          <aside className="space-y-5">
            <Panel>
              <PanelHeader title="Designations" />
              <NamedList
                icon={Briefcase}
                items={designations.data.map((d) => ({ id: d.id, name: d.name, sub: d.description }))}
                subLabel="Description (optional)"
                emptyText="No designations yet, such as Engineer or Accountant."
                onSave={async (x) => { if (c) await hr.saveDesignation(c, orgId, { id: x.id, name: x.name, description: x.sub }); }}
                onDelete={removeDesignation}
              />
            </Panel>
            <Panel>
              <PanelHeader title="Branches and locations" />
              <NamedList
                icon={MapPin}
                items={branches.data.map((b) => ({ id: b.id, name: b.name, sub: b.address }))}
                subLabel="Address (optional)"
                emptyText="No branches yet. Add one for each office or site."
                onSave={async (x) => { if (c) await hr.saveBranch(c, orgId, { id: x.id, name: x.name, address: x.sub }); }}
                onDelete={removeBranch}
              />
            </Panel>
          </aside>
        )}
      </div>
    </div>
  );
}

/** A short list of names (designations or branches) with an add, rename and remove. */
function NamedList({ icon: Icon, items, subLabel, emptyText, onSave, onDelete }: {
  icon: ComponentType<{ className?: string }>;
  items: Array<{ id: string; name: string; sub: string }>;
  subLabel: string;
  emptyText: string;
  onSave: (x: { id?: string; name: string; sub: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<{ id?: string; name: string; sub: string }>({ name: '', sub: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSave({ id: draft.id, name: draft.name, sub: draft.sub });
      setDraft({ name: '', sub: '' });
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      {items.length === 0 ? (
        <p className="text-[13px] text-slate-500 dark:text-slate-400">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-white/10">
          {items.map((x) => (
            <li key={x.id} className="flex items-center gap-2 py-2 text-sm">
              <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-900 dark:text-white">{x.name}</p>
                {x.sub && <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{x.sub}</p>}
              </div>
              <button type="button" aria-label={`Edit ${x.name}`} onClick={() => setDraft({ id: x.id, name: x.name, sub: x.sub })} className="text-slate-500 hover:text-slate-900 dark:hover:text-white"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>
              <button type="button" aria-label={`Remove ${x.name}`} onClick={() => onDelete(x.id)} className="text-slate-500 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="space-y-2" aria-label={draft.id ? 'Edit entry' : 'Add entry'}>
        <input aria-label="Name" required maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name" className={inputCls} />
        <div className="space-y-1">
          <label className={labelCls}>{subLabel}</label>
          <input maxLength={300} value={draft.sub} onChange={(e) => setDraft({ ...draft, sub: e.target.value })} className={inputCls} />
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          {draft.id && <button type="button" onClick={() => setDraft({ name: '', sub: '' })} className={btnSecondary}>Cancel</button>}
          <button type="submit" disabled={busy || !draft.name.trim()} className={btnPrimary}>
            {draft.id ? <Pencil className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Saving…' : draft.id ? 'Save' : 'Add'}
          </button>
        </div>
      </form>
    </div>
  );
}
