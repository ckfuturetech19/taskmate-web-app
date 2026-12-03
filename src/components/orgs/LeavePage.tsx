import { useState, type FormEvent } from 'react';
import { CalendarDays, Pencil, Plus, Undo2 } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import type { DataContext } from '@/data/guard';
import * as lv from '@/data/orgsLeave';
import { useApprovedLeave, useDataContext, useEmployees, useLeaveQueue, useLeaveTypes, useMyBalances, useMyLeave } from '@/hooks/useOrgs';
import {
  LEAVE_NOTE_MAX,
  LEAVE_STATUS_LABEL,
  LEAVE_TYPE_NAME_MAX,
  MAX_ANNUAL_DAYS,
  daysLeft,
  leaveDays,
  leaveRequestProblem,
  leaveTypeProblem,
  type LeaveStatus,
} from '@/lib/orgLeave';
import { friendly, shortDate } from './format';
import { useOrg } from './orgContext';
import { Avatar, Failed, Field, LoadingRows } from './shared';

const STATUS_CLASS: Record<LeaveStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300',
  cancelled: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
};

const Badge = ({ status }: { status: LeaveStatus }) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_CLASS[status]}`}>{LEAVE_STATUS_LABEL[status]}</span>
);

const span = (startDate: string, endDate: string) => (startDate === endDate ? shortDate(startDate) : `${shortDate(startDate)} – ${shortDate(endDate)}`);

/**
 * Leave: the person's balances and requests, the decisions waiting for the signed-in person (their reports' requests;
 * everything for owners and admins), and, for owners and admins, the leave types and approved leave they may withdraw.
 */
export default function LeavePage() {
  const { orgId, uid, manage, memberName } = useOrg();
  const c = useDataContext();
  const year = String(new Date().getFullYear());
  const employees = useEmployees(orgId, true);
  const types = useLeaveTypes(orgId, true);
  const balances = useMyBalances(orgId, year, true);
  const mine = useMyLeave(orgId, true);
  const reportUids = (employees.data ?? []).filter((e) => e.reportingManagerId === uid).map((e) => e.uid);
  const scope: 'all' | string[] = manage ? 'all' : reportUids;
  const queue = useLeaveQueue(orgId, scope, manage || reportUids.length > 0);
  const approved = useApprovedLeave(orgId, year, manage);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  if (types.loading || balances.loading || mine.loading || employees.loading) return <LoadingRows rows={6} />;
  const failed = types.error ?? balances.error ?? mine.error ?? employees.error ?? queue.error ?? approved.error;
  if (failed) return <Failed error={failed} />;

  const myRecord = employees.data.find((e) => e.uid === uid) ?? null;
  const activeTypes = types.data.filter((t) => t.active);
  const typeName = (id: string) => types.data.find((t) => t.id === id)?.name ?? 'Leave';
  const mineSorted = [...mine.data].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const approvedSorted = [...approved.data].sort((a, b) => a.startDate.localeCompare(b.startDate));
  // Nobody decides their own request: it stays with the person's manager or an owner or admin.
  const queueSorted = queue.data.filter((r) => r.uid !== uid).sort((a, b) => a.startDate.localeCompare(b.startDate));

  const withdraw = async (id: string, message: string) => {
    if (!c || !window.confirm(message)) return;
    setError('');
    setNotice('');
    try {
      await lv.withdrawLeave(c, orgId, id);
      setNotice('Leave withdrawn. Its days are back in the balance.');
    } catch (e) {
      setError(friendly(e));
    }
  };

  return (
    <div className="max-w-4xl space-y-5">
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <Panel>
        <PanelHeader title={`Your leave · ${year}`} />
        {activeTypes.length === 0 ? (
          <EmptyState icon={CalendarDays} title="No leave types yet" body={manage ? 'Add a leave type below, such as Annual or Sick.' : 'An owner or admin sets up the leave types.'} />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {activeTypes.map((t) => {
              const b = balances.data.find((x) => x.typeId === t.id);
              const used = b?.used ?? 0;
              const pending = b?.pending ?? 0;
              return (
                <div key={t.id} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                  <p className="text-[13px] font-medium text-slate-600 dark:text-slate-400">{t.name}</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">{daysLeft(t.annualDays, used, pending)} <span className="text-sm font-normal text-slate-500">of {t.annualDays} left</span></p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">{used} used · {pending} waiting for a decision</p>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel>
        <PanelHeader title="Request leave" />
        {!myRecord ? (
          <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Ask an owner or admin to create your employee record first. Leave is kept against it.</p>
        ) : (
          <RequestForm c={c} orgId={orgId} types={activeTypes} onSent={(msg) => { setError(''); setNotice(msg); }} onError={(msg) => { setNotice(''); setError(msg); }} />
        )}
      </Panel>

      <Panel>
        <PanelHeader title="Your requests" />
        {mineSorted.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 dark:text-slate-400">No requests yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Your leave requests">
            {mineSorted.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900 dark:text-white">{typeName(r.typeId)} · {span(r.startDate, r.endDate)}</p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {r.days} day{r.days === 1 ? '' : 's'}{r.reason ? ` · ${r.reason}` : ''}{r.decisionNote ? ` · Note: ${r.decisionNote}` : ''}
                  </p>
                </div>
                <Badge status={r.status} />
                {r.status === 'pending' && (
                  <button type="button" onClick={() => void withdraw(r.id, 'Withdraw this request? Its days go back to your balance.')} className={btnSecondary}>
                    <Undo2 className="h-4 w-4" aria-hidden="true" />Withdraw
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {(manage || reportUids.length > 0) && (
        <Panel>
          <PanelHeader title={`Waiting for a decision · ${queueSorted.length}`} />
          {queueSorted.length === 0 ? (
            <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Nothing is waiting for you.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Requests waiting for a decision">
              {queueSorted.map((r) => (
                <DecisionRow key={r.id} c={c} orgId={orgId} request={r} who={memberName(r.uid)} typeName={typeName(r.typeId)} onDone={(msg) => { setError(''); setNotice(msg); }} onError={(msg) => { setNotice(''); setError(msg); }} />
              ))}
            </ul>
          )}
        </Panel>
      )}

      {manage && (
        <Panel>
          <PanelHeader title={`Approved leave in ${year}`} />
          {approvedSorted.length === 0 ? (
            <p className="p-4 text-sm text-slate-500 dark:text-slate-400">No approved leave this year.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Approved leave">
              {approvedSorted.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <Avatar name={memberName(r.uid)} className="h-7 w-7" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900 dark:text-white">{memberName(r.uid)} · {r.typeName}</p>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">{span(r.startDate, r.endDate)} · {r.days} day{r.days === 1 ? '' : 's'}</p>
                  </div>
                  <button type="button" onClick={() => void withdraw(r.id, `Withdraw ${memberName(r.uid)}'s approved leave? The days go back and it leaves the team calendar.`)} className={btnSecondary}>
                    <Undo2 className="h-4 w-4" aria-hidden="true" />Withdraw
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {manage && <LeaveTypesPanel c={c} orgId={orgId} types={types.data} onDone={(msg) => { setError(''); setNotice(msg); }} onError={(msg) => { setNotice(''); setError(msg); }} />}
    </div>
  );
}

/* ------------------------------------------------------------ request form */

function RequestForm({ c, orgId, types, onSent, onError }: {
  c: DataContext | null;
  orgId: string;
  types: lv.LeaveType[];
  onSent: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [typeId, setTypeId] = useState('');
  const [startDate, setStart] = useState('');
  const [endDate, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const chosen = typeId || types[0]?.id || '';
  const days = startDate && endDate ? leaveDays(startDate, endDate) : null;
  const problem = startDate && endDate ? leaveRequestProblem({ startDate, endDate, reason }) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || !chosen) return;
    setBusy(true);
    try {
      await lv.submitLeave(c, orgId, { typeId: chosen, startDate, endDate, reason });
      onSent(`Sent for approval: ${days} day${days === 1 ? '' : 's'}.`);
      setStart('');
      setEnd('');
      setReason('');
    } catch (err) {
      onError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  if (types.length === 0) {
    return <p className="p-4 text-sm text-slate-500 dark:text-slate-400">There is no leave type to request yet.</p>;
  }

  return (
    <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2" aria-label="Request leave">
      <Field id="leave-type" text="Leave type">
        <select id="leave-type" value={chosen} onChange={(e) => setTypeId(e.target.value)} className={inputCls}>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="leave-start" text="First day">
          <input id="leave-start" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} required className={inputCls} />
        </Field>
        <Field id="leave-end" text="Last day">
          <input id="leave-end" type="date" value={endDate} onChange={(e) => setEnd(e.target.value)} required className={inputCls} />
        </Field>
      </div>
      <Field id="leave-reason" text="Reason" hint={days ? `${days} day${days === 1 ? '' : 's'}, both days included.` : 'Optional. Only you and whoever decides see it.'}>
        <input id="leave-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={inputCls} />
      </Field>
      <div className="flex items-end justify-end">
        <button type="submit" disabled={busy || !!problem || !chosen} className={btnPrimary}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Sending…' : 'Send request'}
        </button>
      </div>
      {problem && <p role="alert" className="text-sm text-amber-700 sm:col-span-2 dark:text-amber-300">{problem}</p>}
    </form>
  );
}

/* ------------------------------------------------------------ decisions */

function DecisionRow({ c, orgId, request, who, typeName, onDone, onError }: {
  c: DataContext | null;
  orgId: string;
  request: lv.LeaveRequest;
  who: string;
  typeName: string;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const decide = async (approve: boolean) => {
    if (!c) return;
    setBusy(true);
    try {
      await lv.decideLeave(c, orgId, request.id, approve, note);
      onDone(`${approve ? 'Approved' : 'Rejected'}: ${who}, ${request.days} day${request.days === 1 ? '' : 's'}.`);
    } catch (err) {
      onError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="space-y-2 px-4 py-3 text-sm">
      <div>
        <p className="font-medium text-slate-900 dark:text-white">{who} · {typeName}</p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
          {span(request.startDate, request.endDate)} · {request.days} day{request.days === 1 ? '' : 's'}{request.reason ? ` · ${request.reason}` : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label={`Note for ${who}`} value={note} maxLength={LEAVE_NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className={`${inputCls} max-w-xs`} />
        <button type="button" disabled={busy} onClick={() => void decide(true)} className={btnPrimary}>Approve</button>
        <button type="button" disabled={busy} onClick={() => void decide(false)} className={btnSecondary}>Reject</button>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------ leave types */

function LeaveTypesPanel({ c, orgId, types, onDone, onError }: {
  c: DataContext | null;
  orgId: string;
  types: lv.LeaveType[];
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const blank = { id: undefined as string | undefined, name: '', annualDays: 0, active: true };
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const save = async (next: { id?: string; name: string; annualDays: number; active: boolean }, quiet = false) => {
    if (!c) return;
    const check = leaveTypeProblem(next);
    if (check) {
      setProblem(check);
      return;
    }
    setBusy(true);
    setProblem('');
    try {
      await lv.saveLeaveType(c, orgId, next);
      // Archiving or restoring a row leaves the add/edit form as it was.
      if (!quiet) {
        onDone(next.id ? 'Leave type saved.' : 'Leave type added.');
        setDraft(blank);
      }
    } catch (err) {
      onError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <PanelHeader title="Leave types" />
      <div className="space-y-4 p-4">
        {types.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No leave types yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Leave types">
            {[...types].sort((a, b) => a.name.localeCompare(b.name)).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900 dark:text-white">{t.name}{!t.active && <span className="ml-2 text-[12px] font-normal text-slate-500">archived</span>}</p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">{t.annualDays} days a year</p>
                </div>
                <button type="button" aria-label={`Edit ${t.name}`} onClick={() => setDraft({ id: t.id, name: t.name, annualDays: t.annualDays, active: t.active })} className="text-slate-500 hover:text-slate-900 dark:hover:text-white">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button type="button" disabled={busy} onClick={() => void save({ id: t.id, name: t.name, annualDays: t.annualDays, active: !t.active }, true)} className={btnSecondary}>
                  {t.active ? 'Archive' : 'Restore'}
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void save(draft); }} className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-[1fr_auto_auto] dark:border-white/10" aria-label={draft.id ? 'Edit leave type' : 'Add leave type'}>
          <Field id="type-name" text={draft.id ? 'Edit name' : 'New leave type'}>
            <input id="type-name" value={draft.name} maxLength={LEAVE_TYPE_NAME_MAX} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Annual, Sick, Unpaid…" className={inputCls} />
          </Field>
          <Field id="type-days" text="Days a year">
            <input id="type-days" type="number" min={0} max={MAX_ANNUAL_DAYS} value={draft.annualDays} onChange={(e) => setDraft({ ...draft, annualDays: Number(e.target.value) })} className={`${inputCls} w-28`} />
          </Field>
          <div className="flex items-end gap-2">
            {draft.id && <button type="button" onClick={() => { setDraft(blank); setProblem(''); }} className={btnSecondary}>Cancel</button>}
            <button type="submit" disabled={busy} className={btnPrimary}>{draft.id ? 'Save' : 'Add'}</button>
          </div>
          {problem && <p role="alert" className="text-sm text-red-600 sm:col-span-3 dark:text-red-400">{problem}</p>}
        </form>
      </div>
    </Panel>
  );
}
