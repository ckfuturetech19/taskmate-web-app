import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Download, FileText, Paperclip, Pencil, Trash2, User } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import type { DataContext } from '@/data/guard';
import type { Department } from '@/data/orgsRepo';
import * as hr from '@/data/orgsHr';
import { storage } from '@/lib/firebase';
import { useBranches, useDataContext, useDepartments, useDesignations, useEmployeeDocuments, useEmployees } from '@/hooks/useOrgs';
import { departmentLabel } from '@/lib/orgDepartments';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABEL,
  EMPLOYEE_STATUSES,
  EMPLOYEE_STATUS_LABEL,
  EMPLOYMENT_LABEL,
  EMPLOYMENT_TYPES,
  PHONE_MAX,
  type DocumentCategory,
  type EmployeeStatus,
  type EmploymentType,
} from '@/lib/orgEmployees';
import { ATTACHMENT_TYPES, attachmentProblem, formatFileSize } from '@/lib/orgFiles';
import { friendly, shortDate } from './format';
import { useOrg } from './orgContext';
import { Avatar, Failed, Field, LoadingRows, RoleBadge } from './shared';

/**
 * One person's employee record. Staff read it; owners and admins create and change it and keep the documents
 * for it. Guests have no employee record.
 */
export default function EmployeePage() {
  const { uid = '' } = useParams();
  // Keyed by uid, so switching to another person starts from a clean state.
  return <EmployeeProfile key={uid} uid={uid} />;
}

function EmployeeProfile({ uid }: { uid: string }) {
  const { orgId, manage, members, memberName } = useOrg();
  const c = useDataContext();
  const employees = useEmployees(orgId, true);
  const departments = useDepartments(orgId);
  const designations = useDesignations(orgId);
  const branches = useBranches(orgId);
  const docs = useEmployeeDocuments(orgId, uid, manage);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  const member = members.find((m) => m.uid === uid);
  const emp = employees.data.find((e) => e.uid === uid) ?? null;

  if (employees.loading || departments.loading || designations.loading || branches.loading || (manage && docs.loading)) {
    return <LoadingRows rows={6} />;
  }
  const failed = employees.error ?? departments.error ?? designations.error ?? branches.error ?? (manage ? docs.error : null);
  if (failed) return <Failed error={failed} />;

  if (!member || member.role === 'guest') {
    return (
      <div className="space-y-5">
        <BackLink orgId={orgId} />
        <Panel>
          <EmptyState icon={User} title="Not in the directory" body="Only members of the organization have an employee record. Guests do not." />
        </Panel>
      </div>
    );
  }

  const name = memberName(uid);
  const nameOf = (id: string | null, list: Array<{ id: string; name: string }>) => list.find((x) => x.id === id)?.name ?? '';
  const deptName = departmentLabel(departments.data, emp?.departmentId ?? null);
  const managers = members
    .filter((m) => m.role !== 'guest' && m.uid !== uid)
    .map((m) => ({ uid: m.uid, name: memberName(m.uid) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="max-w-3xl space-y-5">
      <BackLink orgId={orgId} />

      <header className="flex flex-wrap items-center gap-3">
        <Avatar name={name} className="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{name}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {emp ? emp.code : 'No employee record yet'}{deptName ? ` · ${deptName}` : ''}
          </p>
        </div>
        {emp?.status === 'exited' && (
          <span className="rounded-full bg-slate-200 px-2.5 py-1 text-[12px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-300">{EMPLOYEE_STATUS_LABEL.exited}</span>
        )}
        <RoleBadge role={member.role} />
      </header>

      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}

      {emp && !editing && (
        <Panel>
          <PanelHeader
            title="Employment"
            action={manage ? (
              <button type="button" onClick={() => { setNotice(''); setEditing(true); }} className={btnSecondary}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </button>
            ) : undefined}
          />
          <dl className="grid gap-x-6 gap-y-4 p-4 text-sm sm:grid-cols-2">
            <Detail label="Employee code" value={emp.code} />
            <Detail label="Status" value={EMPLOYEE_STATUS_LABEL[emp.status]} />
            <Detail label="Designation" value={nameOf(emp.designationId, designations.data) || '—'} />
            <Detail label="Branch" value={nameOf(emp.branchId, branches.data) || '—'} />
            <Detail label="Department" value={deptName || '—'} />
            <Detail label="Reports to" value={emp.reportingManagerId ? memberName(emp.reportingManagerId) : '—'} />
            <Detail label="Employment type" value={EMPLOYMENT_LABEL[emp.employmentType]} />
            <Detail label="Phone" value={emp.phone || '—'} />
            <Detail label="Joined" value={dayLabel(emp.joinedOn)} />
            <Detail label="Left" value={dayLabel(emp.exitedOn)} />
          </dl>
        </Panel>
      )}

      {manage && (!emp || editing) && (
        <Panel>
          <PanelHeader title={emp ? 'Edit employment' : 'Create employee record'} />
          {!emp && (
            <p className="px-4 pt-4 text-[13px] text-slate-500 dark:text-slate-400">
              The employee code is handed out automatically (EMP-0001, EMP-0002 and so on) and never changes.
            </p>
          )}
          <EmployeeForm
            key={emp ? `edit-${emp.code}` : 'create'}
            c={c}
            orgId={orgId}
            uid={uid}
            isNew={!emp}
            initial={emp ? fromEmployee(emp) : blankForm()}
            designations={designations.data}
            branches={branches.data}
            departments={departments.data}
            managers={managers}
            onDone={(code) => {
              setEditing(false);
              setNotice(code ? `Employee record created: ${code}.` : 'Saved.');
            }}
            onCancel={emp ? () => setEditing(false) : undefined}
          />
        </Panel>
      )}

      {!emp && !manage && (
        <Panel>
          <EmptyState icon={User} title="No employee record yet" body="Owners and admins create the record for each person." />
        </Panel>
      )}

      {manage && emp && <DocumentsPanel c={c} orgId={orgId} uid={uid} docs={docs.data} />}
    </div>
  );
}

/* ----------------------------------------------------------- form */

interface FormState {
  designationId: string;
  branchId: string;
  departmentId: string;
  reportingManagerId: string;
  employmentType: EmploymentType;
  joinedOn: string;
  exitedOn: string;
  status: EmployeeStatus;
  phone: string;
}

const blankForm = (): FormState => ({
  designationId: '', branchId: '', departmentId: '', reportingManagerId: '',
  employmentType: 'full_time', joinedOn: '', exitedOn: '', status: 'active', phone: '',
});

const fromEmployee = (e: hr.Employee): FormState => ({
  designationId: e.designationId ?? '',
  branchId: e.branchId ?? '',
  departmentId: e.departmentId ?? '',
  reportingManagerId: e.reportingManagerId ?? '',
  employmentType: e.employmentType,
  joinedOn: e.joinedOn ?? '',
  exitedOn: e.exitedOn ?? '',
  status: e.status,
  phone: e.phone,
});

/** The form's blanks are empty strings; the record keeps nothing for them (null). */
const toInput = (f: FormState): hr.EmployeeInput => ({
  designationId: f.designationId || null,
  branchId: f.branchId || null,
  departmentId: f.departmentId || null,
  reportingManagerId: f.reportingManagerId || null,
  employmentType: f.employmentType,
  joinedOn: f.joinedOn || null,
  exitedOn: f.exitedOn || null,
  status: f.status,
  phone: f.phone,
});

interface EmployeeFormProps {
  c: DataContext | null;
  orgId: string;
  uid: string;
  isNew: boolean;
  initial: FormState;
  designations: hr.Designation[];
  branches: hr.Branch[];
  departments: Department[];
  managers: Array<{ uid: string; name: string }>;
  onDone: (code?: string) => void;
  onCancel?: () => void;
}

function EmployeeForm({ c, orgId, uid, isNew, initial, designations, branches, departments, managers, onDone, onCancel }: EmployeeFormProps) {
  const [f, setF] = useState<FormState>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setF((x) => ({ ...x, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    const input = toInput(f);
    const problem = hr.employeeInputProblem(input);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (isNew) {
        const code = await hr.createEmployeeProfile(c, orgId, uid, input);
        onDone(code);
      } else {
        await hr.updateEmployeeProfile(c, orgId, uid, input);
        onDone();
      }
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 p-4" aria-label={isNew ? 'Create employee record' : 'Edit employment'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="emp-designation" text="Designation">
          <select id="emp-designation" value={f.designationId} onChange={(e) => set('designationId', e.target.value)} className={inputCls}>
            <option value="">None</option>
            {designations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field id="emp-branch" text="Branch">
          <select id="emp-branch" value={f.branchId} onChange={(e) => set('branchId', e.target.value)} className={inputCls}>
            <option value="">None</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field id="emp-department" text="Department">
          <select id="emp-department" value={f.departmentId} onChange={(e) => set('departmentId', e.target.value)} className={inputCls}>
            <option value="">None</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{departmentLabel(departments, d.id)}</option>)}
          </select>
        </Field>
        <Field id="emp-manager" text="Reporting manager">
          <select id="emp-manager" value={f.reportingManagerId} onChange={(e) => set('reportingManagerId', e.target.value)} className={inputCls}>
            <option value="">None</option>
            {managers.map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
          </select>
        </Field>
        <Field id="emp-type" text="Employment type">
          <select id="emp-type" value={f.employmentType} onChange={(e) => set('employmentType', e.target.value as EmploymentType)} className={inputCls}>
            {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{EMPLOYMENT_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field id="emp-status" text="Status">
          <select id="emp-status" value={f.status} onChange={(e) => set('status', e.target.value as EmployeeStatus)} className={inputCls}>
            {EMPLOYEE_STATUSES.map((s) => <option key={s} value={s}>{EMPLOYEE_STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field id="emp-joined" text="Joined on" hint="Leave empty if unknown.">
          <input id="emp-joined" type="date" value={f.joinedOn} onChange={(e) => set('joinedOn', e.target.value)} className={inputCls} />
        </Field>
        <Field id="emp-exited" text="Left on" hint="Only for someone who has exited.">
          <input id="emp-exited" type="date" value={f.exitedOn} onChange={(e) => set('exitedOn', e.target.value)} className={inputCls} />
        </Field>
        <Field id="emp-phone" text="Phone">
          <input id="emp-phone" type="tel" maxLength={PHONE_MAX} value={f.phone} onChange={(e) => set('phone', e.target.value)} className={inputCls} />
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>}
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving…' : isNew ? 'Create record' : 'Save'}</button>
      </div>
    </form>
  );
}

/* ----------------------------------------------------------- documents */

function DocumentsPanel({ c, orgId, uid, docs }: { c: DataContext | null; orgId: string; uid: string; docs: hr.EmployeeDocument[] }) {
  const [category, setCategory] = useState<DocumentCategory>('contract');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (message: string, fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(`${message}: ${friendly(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const download = (d: hr.EmployeeDocument) => run('Could not download the file', async () => {
    const blob = await hr.readEmployeeDocument(storage, d);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = d.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const remove = (d: hr.EmployeeDocument) => {
    if (!c || !window.confirm(`Delete ${d.name}? This cannot be undone.`)) return;
    void run('Could not delete the document', () => hr.removeEmployeeDocument(c, storage, orgId, uid, d));
  };

  const add = (file: File) => {
    if (!c) return;
    const reason = attachmentProblem(file);
    if (reason) {
      setError(reason);
      return;
    }
    void run('Could not add the document', () => hr.addEmployeeDocument(c, storage, orgId, uid, file, category));
  };

  return (
    <Panel>
      <PanelHeader title={`Documents · ${docs.length}`} />
      <div className="space-y-3 p-4">
        {docs.length === 0 ? (
          <p className="text-[13px] text-slate-500 dark:text-slate-400">No documents yet. Keep contracts, identity papers, certificates and policies here.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Employee documents">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2.5">
                <FileText className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{d.name}</p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {DOCUMENT_CATEGORY_LABEL[d.category]} · {formatFileSize(d.size)}{d.uploadedAt ? ` · added ${shortDate(d.uploadedAt)}` : ''}
                  </p>
                </div>
                <button type="button" disabled={busy} aria-label={`Download ${d.name}`} onClick={() => void download(d)} className="text-slate-500 hover:text-slate-900 dark:hover:text-white">
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" disabled={busy} aria-label={`Delete ${d.name}`} onClick={() => remove(d)} className="text-slate-500 hover:text-red-600">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
          <Field id="doc-category" text="Category">
            <select id="doc-category" value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)} className={inputCls}>
              {DOCUMENT_CATEGORIES.map((k) => <option key={k} value={k}>{DOCUMENT_CATEGORY_LABEL[k]}</option>)}
            </select>
          </Field>
          <label className={`${btnSecondary} inline-flex cursor-pointer items-center gap-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            <Paperclip className="h-4 w-4" aria-hidden="true" />
            Add a document
            <input
              type="file"
              className="sr-only"
              accept={Object.keys(ATTACHMENT_TYPES).join(',')}
              disabled={busy}
              aria-label="Add a document"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) add(file);
              }}
            />
          </label>
        </div>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
          Up to 10 MB: PDF, image, Word, Excel, PowerPoint, text or CSV. A stored file cannot be replaced: delete it, then add the new one.
        </p>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </Panel>
  );
}

/* ----------------------------------------------------------- small parts */

function BackLink({ orgId }: { orgId: string }) {
  return (
    <Link to={`/orgs/${orgId}/directory`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      Directory
    </Link>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-slate-900 dark:text-white">{value}</dd>
    </div>
  );
}

/** A day kept as YYYY-MM-DD, shown as the person reads it. Built in local time, so no time zone shifts it. */
function dayLabel(day: string | null): string {
  if (!day) return '—';
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
