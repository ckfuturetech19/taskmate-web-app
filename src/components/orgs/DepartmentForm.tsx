import { useState, type FormEvent } from 'react';
import { btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { useDataContext } from '@/hooks/useOrgs';
import { parentChoices, subdepartmentsOf } from '@/lib/orgDepartments';
import { useOrg } from './orgContext';
import { Field, select } from './shared';
import { friendly } from './format';

/**
 * Create or edit a department. Its parent is a top-level department (or none). A department that has
 * subdepartments stays at the top level, so its parent choice is locked.
 */
export default function DepartmentForm({ department, parentId, departments, members, memberName, onDone }: {
  department: o.Department | null;
  /** The parent a new department starts under (for "New subdepartment"). */
  parentId?: string | null;
  departments: o.Department[];
  members: o.OrgMember[];
  memberName: (uid: string) => string;
  onDone: () => void;
}) {
  const { orgId } = useOrg();
  const c = useDataContext();
  const [name, setName] = useState(department?.name ?? '');
  const [description, setDescription] = useState(department?.description ?? '');
  const [parent, setParent] = useState<string>(department?.parentId ?? parentId ?? '');
  const [managerIds, setManagerIds] = useState<string[]>(department?.managerIds ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hasChildren = department ? subdepartmentsOf(departments, department.id).length > 0 : false;
  const choices = parentChoices(departments, department?.id ?? null);
  const managerCandidates = members.filter((m) => m.role !== 'guest');
  const toggle = (id: string) => setManagerIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      if (department) {
        await o.updateDepartment(c, orgId, department.id, { name, description, managerIds, parentId: parent || null });
      } else {
        await o.createDepartment(c, orgId, { name, description, parentId: parent || null, managerIds });
      }
      onDone();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" aria-label={department ? 'Edit department' : 'New department'}>
      <Field id="dept-name" text="Name">
        <input id="dept-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
      </Field>
      <Field id="dept-desc" text="Description">
        <input id="dept-desc" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
      </Field>
      <Field
        id="dept-parent"
        text="Under"
        hint={hasChildren ? 'This department has subdepartments, so it stays at the top level.' : 'Top level, or one level under a top-level department.'}
      >
        <select id="dept-parent" value={parent} disabled={hasChildren} onChange={(e) => setParent(e.target.value)} className={select}>
          <option value="">Top level</option>
          {choices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Managers</legend>
        {managerCandidates.length === 0 ? (
          <p className="text-[13px] text-slate-500 dark:text-slate-400">Add people to the organization first.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {managerCandidates.map((m) => (
              <label key={m.uid} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-white/10">
                <input type="checkbox" checked={managerIds.includes(m.uid)} onChange={() => toggle(m.uid)} />
                <span className="truncate">{memberName(m.uid)}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={btnSecondary}>Cancel</button>
        <button type="submit" disabled={busy || !name.trim()} className={btnPrimary}>{busy ? 'Saving…' : 'Save department'}</button>
      </div>
    </form>
  );
}
