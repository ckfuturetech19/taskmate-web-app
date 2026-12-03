import { useEffect, useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary } from '@/components/app/kit';
import { useAllOrgTasks, useAllWeek, useDataContext, useProjects, useProjectTasks, useProjectWeek } from '@/hooks/useOrgs';
import { setAllocation, setProjectBudget } from '@/data/orgsPlan';
import { formatMinutes } from '@/lib/orgAttendance';
import { budgetStatus, minutesFromHours, mondayOf, WEEK_MINUTES } from '@/lib/orgPlan';
import { canManageProject } from '@/lib/orgLogic';
import { useOrg } from './orgContext';
import { Failed, LoadingRows, Stat, label, select } from './shared';
import WeekNav from './WeekNav';

/** The largest budget the rules accept, in minutes. */
const BUDGET_MAX_MINUTES = 10_000_000;
const INPUT = 'h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-[#0f0f16] dark:text-slate-100';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Hours in an input box: "6", "2.5", or blank for none. */
const hoursText = (minutes: number | null | undefined) => (minutes ? String(Math.round((minutes / 60) * 100) / 100) : '');

/** Minutes from typed hours. Blank is zero; text that is not a number of hours, or more than `max` minutes, is null. */
function typedMinutes(text: string, max: number): number | null {
  const t = text.trim();
  if (t === '') return 0;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const m = minutesFromHours(t);
  return m <= max ? m : null;
}

/**
 * Planning for the projects you manage: the hours planned for each person this week, and each project's budget
 * against what has been logged. Owners and admins also see every project side by side. The rules decide what each
 * person may write; this page offers only the projects the signed-in person can manage.
 */
export default function PlanPage() {
  const { orgId, role, uid, staff, memberName } = useOrg();
  const c = useDataContext();
  const projects = useProjects(orgId, staff);
  const seesAll = role === 'owner' || role === 'admin';

  const managed = useMemo(() => projects.data.filter((p) => canManageProject(role, p, uid)), [projects.data, role, uid]);
  const [choice, setChoice] = useState('');
  const project = managed.find((p) => p.id === choice) ?? managed[0] ?? null;
  const projectId = project?.id ?? '';
  const memberIds = project?.memberIds;

  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const week = useProjectWeek(orgId, projectId, weekStart, !!projectId);
  const tasks = useProjectTasks(orgId, projectId, staff);
  const everyWeek = useAllWeek(orgId, weekStart, seesAll);
  const everyTask = useAllOrgTasks(orgId, seesAll ? projects.data.map((p) => p.id) : [], staff);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    setDrafts({});
    setBudgetDraft(null);
    setNotice(null);
  }, [projectId, weekStart]);

  const plannedByUid = new Map(week.data.map((a) => [a.uid, a.minutes]));
  // Everyone on the project, plus anyone already planned on it.
  const people = useMemo(() => {
    const ids = new Set([...(memberIds ?? []), ...week.data.map((a) => a.uid)]);
    return [...ids].sort((a, b) => memberName(a).localeCompare(memberName(b)));
  }, [memberIds, week.data, memberName]);

  // The hours that differ from what is saved. A value that is not a number of hours shows as null and is refused.
  const planChanges = people.flatMap((person) => {
    if (!(person in drafts)) return [];
    const minutes = typedMinutes(drafts[person], WEEK_MINUTES);
    return minutes === (plannedByUid.get(person) ?? 0) ? [] : [{ uid: person, minutes }];
  });

  const savePlan = async () => {
    if (!c || !project) return;
    if (planChanges.some((ch) => ch.minutes === null)) {
      setNotice({ ok: false, text: 'Enter hours as a number, up to 168 a week for one person.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    const results = await Promise.allSettled(planChanges.map((ch) => setAllocation(c, orgId, {
      projectId: project.id, uid: ch.uid, weekStart, minutes: ch.minutes ?? 0,
    })));
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed === 0) {
      setDrafts({});
      setNotice({ ok: true, text: planChanges.length === 1 ? 'Saved 1 plan.' : `Saved ${planChanges.length} plans.` });
    } else {
      setNotice({ ok: false, text: `${failed} of ${planChanges.length} plans did not save. Check your access, then try again.` });
    }
    setBusy(false);
  };

  const saveBudget = async () => {
    if (!c || !project || budgetDraft === null) return;
    const text = budgetDraft.trim();
    const minutes = text === '' ? null : typedMinutes(text, BUDGET_MAX_MINUTES);
    if (text !== '' && minutes === null) {
      setNotice({ ok: false, text: 'Enter the budget as a number of hours.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await setProjectBudget(c, orgId, project.id, minutes);
      setBudgetDraft(null);
      setNotice({ ok: true, text: minutes === null ? 'Budget cleared.' : 'Budget saved.' });
    } catch {
      setNotice({ ok: false, text: 'Could not save the budget. Check your access, then try again.' });
    } finally {
      setBusy(false);
    }
  };

  if (projects.loading) return <LoadingRows rows={5} />;
  if (projects.error) return <Failed error={projects.error} />;
  if (!project) {
    return (
      <Panel>
        <EmptyState icon={Target} title="No projects to plan" body="Hours are planned by a project's managers. You do not manage any project in this organization." />
      </Panel>
    );
  }

  const plannedWeek = sum(week.data.map((a) => a.minutes));
  const logged = sum(tasks.data.map((t) => t.actualMinutes));
  const status = budgetStatus(project.budgetMinutes, plannedWeek, logged);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="plan-project" className={label}>Project</label>
          <select id="plan-project" className={`${select} sm:w-72`} value={projectId} onChange={(e) => setChoice(e.target.value)}>
            {managed.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <WeekNav weekStart={weekStart} onChange={setWeekStart} />
      </div>

      <Panel>
        <PanelHeader title={project.name} />
        <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Budget" value={project.budgetMinutes === null ? 'None set' : formatMinutes(project.budgetMinutes)} />
          <Stat label="Planned this week" value={formatMinutes(plannedWeek)} />
          <Stat label="Logged to date" value={formatMinutes(logged)} />
          <Stat
            label={status.over ? 'Over budget by' : 'Left in budget'}
            value={status.remaining === null ? '—' : formatMinutes(Math.abs(status.remaining))}
            tone={status.over ? 'warn' : undefined}
          />
        </div>
        <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 p-4 dark:border-white/5">
          <div className="space-y-1.5">
            <label htmlFor="plan-budget" className={label}>Budget in hours (blank for none)</label>
            <input
              id="plan-budget"
              inputMode="decimal"
              className={`${INPUT} w-40`}
              value={budgetDraft ?? hoursText(project.budgetMinutes)}
              onChange={(e) => setBudgetDraft(e.target.value)}
              disabled={busy}
            />
          </div>
          <button type="button" className={btnSecondary} disabled={busy || budgetDraft === null} onClick={() => void saveBudget()}>
            Save budget
          </button>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Hours this week"
          action={(
            <button type="button" className={btnPrimary} disabled={busy || planChanges.length === 0} onClick={() => void savePlan()}>
              Save plan
            </button>
          )}
        />
        {people.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 dark:text-slate-400">No one is on this project yet. Add members to the project, then plan their hours here.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {people.map((person) => {
              const name = memberName(person);
              return (
                <li key={person} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-100">{name}</span>
                  <input
                    aria-label={`Hours for ${name}`}
                    inputMode="decimal"
                    className={`${INPUT} w-28 text-right tabular-nums`}
                    disabled={busy}
                    value={person in drafts ? drafts[person] : hoursText(plannedByUid.get(person))}
                    onChange={(e) => setDrafts((d) => ({ ...d, [person]: e.target.value }))}
                  />
                  <span className="w-10 text-slate-500 dark:text-slate-400">hours</span>
                </li>
              );
            })}
          </ul>
        )}
        {notice && (
          <p role={notice.ok ? 'status' : 'alert'} className={`px-4 pb-4 text-sm ${notice.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
            {notice.text}
          </p>
        )}
      </Panel>

      {seesAll && (
        <Panel>
          <PanelHeader title="All projects this week" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-2">Project</th>
                  <th scope="col" className="px-4 py-2 text-right">Budget</th>
                  <th scope="col" className="px-4 py-2 text-right">Planned this week</th>
                  <th scope="col" className="px-4 py-2 text-right">Logged to date</th>
                  <th scope="col" className="px-4 py-2 text-right">Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {projects.data.map((p) => {
                  const planned = sum(everyWeek.data.filter((a) => a.projectId === p.id).map((a) => a.minutes));
                  const spent = sum(everyTask.data.filter((t) => t.projectId === p.id).map((t) => t.actualMinutes));
                  const s = budgetStatus(p.budgetMinutes, planned, spent);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">{p.name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-200">
                        {p.budgetMinutes === null ? '—' : formatMinutes(p.budgetMinutes)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-200">{formatMinutes(planned)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-200">{formatMinutes(spent)}</td>
                      <td className={`px-4 py-2.5 text-right tabular-nums ${s.over ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-200'}`}>
                        {s.remaining === null ? '—' : s.over ? `Over by ${formatMinutes(Math.abs(s.remaining))}` : formatMinutes(s.remaining)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
