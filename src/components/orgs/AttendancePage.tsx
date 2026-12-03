import { useEffect, useMemo, useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { Panel, PanelHeader, btnPrimary, btnSecondary } from '@/components/app/kit';
import { useDataContext, useDayBoard, useEmployees, useMyAttendance } from '@/hooks/useOrgs';
import { clockIn, clockOut, type AttendanceRecord } from '@/data/orgsAttendance';
import type { DataContext } from '@/data/guard';
import { dayKey, formatMinutes, lastDays, recordMinutes, stateOf, type AttendanceState } from '@/lib/orgAttendance';
import { useOrg } from './orgContext';
import { Failed, LoadingRows } from './shared';
import { clockTime as clock, dayLabel } from '@/lib/orgTime';

const HISTORY_DAYS = 14;
/** The refusals the data layer raises on purpose; anything else is shown as a general problem. */
const KNOWN_REFUSALS = ['You have already clocked in today.', 'You have already clocked out today.', 'Clock in first.'];

/**
 * Clock in and out, the person's recent days, and (for owners, admins and managers) who is in today. Clock times are
 * the server's; the rules refuse a second clock-in, a second clock-out, and anything written for someone else.
 */
export default function AttendancePage() {
  const { orgId, role, uid, memberName } = useOrg();
  const c = useDataContext();
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = dayKey(now);
  const mine = useMyAttendance(orgId, true);
  const approver = role === 'owner' || role === 'admin' || role === 'manager';
  const employees = useEmployees(orgId, approver);
  // Owners and admins see everyone; a manager sees the active people who report to them.
  const scope = useMemo<'all' | string[]>(() => {
    if (role === 'owner' || role === 'admin') return 'all';
    return employees.data.filter((e) => e.reportingManagerId === uid && e.status === 'active').map((e) => e.uid);
  }, [role, uid, employees.data]);
  const board = useDayBoard(orgId, today, scope, approver);

  if (mine.loading) return <LoadingRows rows={4} />;
  if (mine.error) return <Failed error={mine.error} />;

  const todays = mine.data.find((r) => r.date === today);
  const state = stateOf(todays);

  const act = async (run: (dc: DataContext) => Promise<void>, done: string) => {
    if (!c) return;
    setBusy(true);
    setNotice(null);
    try {
      await run(c);
      setNotice({ ok: true, text: done });
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setNotice({
        ok: false,
        text: KNOWN_REFUSALS.includes(msg) ? msg : 'Could not save that. Check that you have an employee record, then try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const history = lastDays(now, HISTORY_DAYS).map((day) => ({ day, rec: mine.data.find((r) => r.date === day) }));
  const people = employees.data.filter((e) => e.status === 'active' && (scope === 'all' || scope.includes(e.uid)));
  const recordFor = (personUid: string): AttendanceRecord | undefined => board.data.find((r) => r.uid === personUid);
  const countOf = (want: AttendanceState) => people.filter((p) => stateOf(recordFor(p.uid)) === want).length;

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader title={`Today · ${dayLabel(today)}`} />
        <div className="space-y-4 p-4">
          <p className="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
            {todaySummary(todays, now)}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !c || state !== 'not-in'}
              onClick={() => void act((dc) => clockIn(dc, orgId, today), 'Clocked in.')}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Clock in
            </button>
            <button
              type="button"
              className={btnSecondary}
              disabled={busy || !c || state !== 'in'}
              onClick={() => void act((dc) => clockOut(dc, orgId, today), 'Clocked out.')}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Clock out
            </button>
          </div>
          {notice && (
            <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? 'text-sm text-emerald-700 dark:text-emerald-400' : 'text-sm text-rose-700 dark:text-rose-400'}>
              {notice.text}
            </p>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title={`Last ${HISTORY_DAYS} days`} />
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {history.map(({ day, rec }) => (
            <li key={day} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <span className="w-28 font-medium text-slate-800 dark:text-slate-100">{dayLabel(day)}</span>
              {rec?.inAt ? (
                <>
                  <span className="text-slate-600 dark:text-slate-300">In {clock(rec.inAt)}</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {rec.outAt ? `Out ${clock(rec.outAt)}` : day === today ? 'Still in' : 'No clock out'}
                  </span>
                  <span className="ml-auto tabular-nums text-slate-700 dark:text-slate-200">
                    {rec.outAt || day === today ? formatMinutes(recordMinutes(new Date(rec.inAt), rec.outAt ? new Date(rec.outAt) : null, now)) : '—'}
                  </span>
                </>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">No record</span>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      {approver && (
        <Panel>
          <PanelHeader
            title={scope === 'all' ? 'Everyone today' : 'Your team today'}
            action={(
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {countOf('in')} in · {countOf('out')} clocked out · {countOf('not-in')} not clocked in
              </span>
            )}
          />
          {board.error ? (
            <div className="p-4"><Failed error={board.error} /></div>
          ) : people.length === 0 ? (
            <p className="p-4 text-sm text-slate-500 dark:text-slate-400">No one to show yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {people.map((p) => {
                const rec = recordFor(p.uid);
                const s = stateOf(rec);
                return (
                  <li key={p.uid} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-100">{memberName(p.uid)}</span>
                    {s === 'not-in' && <span className="text-slate-400 dark:text-slate-500">Not clocked in</span>}
                    {s === 'in' && rec?.inAt && (
                      <span className="text-slate-600 dark:text-slate-300">
                        In since {clock(rec.inAt)} · {formatMinutes(recordMinutes(new Date(rec.inAt), null, now))} so far
                      </span>
                    )}
                    {s === 'out' && rec?.inAt && rec.outAt && (
                      <span className="text-slate-600 dark:text-slate-300">
                        {clock(rec.inAt)} to {clock(rec.outAt)} · {formatMinutes(recordMinutes(new Date(rec.inAt), new Date(rec.outAt), now))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}

function todaySummary(rec: AttendanceRecord | undefined, now: Date): string {
  if (!rec?.inAt) return 'You have not clocked in yet today.';
  const outAt = rec.outAt ? new Date(rec.outAt) : null;
  const total = formatMinutes(recordMinutes(new Date(rec.inAt), outAt, now));
  return outAt
    ? `Clocked in at ${clock(rec.inAt)} and out at ${clock(rec.outAt)}. ${total} today.`
    : `Clocked in at ${clock(rec.inAt)}. ${total} so far.`;
}
