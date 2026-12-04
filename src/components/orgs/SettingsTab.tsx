import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Lock, Trash2 } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { useDataContext, useOrgDomains } from '@/hooks/useOrgs';
import { checkDomainVerification, requestDomainVerification, revokeDomain, setDomainAutoJoin, type DomainStatus } from '@/data/orgsDomains';
import { ROLE_LABEL } from '@/lib/orgLogic';
import { useOrg } from './orgContext';
import { Failed, label as labelCls } from './shared';
import { friendly, initials } from './format';
import OrgProPanel from './OrgProPanel';
import DeleteOrganizationPanel from './DeleteOrganizationPanel';
import ExportOrganizationPanel from './ExportOrganizationPanel';

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
/** Keeps the data URL under the 120 000-character limit the rules and the repository enforce. */
const MAX_LOGO_BYTES = 85_000;

/** Organization name, description, logo and time tracking. Owners and admins only. */
export default function SettingsTab() {
  const { manage, orgId, role, org } = useOrg();
  if (!manage) {
    return (
      <Panel>
        <EmptyState icon={Lock} title="Owners and admins manage settings" body="Ask an owner or admin to change the name, logo or time tracking." />
      </Panel>
    );
  }
  return (
    <div className="space-y-5">
      <OrgProPanel key={orgId} />
      <SettingsForm key={orgId} />
      <TimePolicyForm key={orgId} />
      <DomainSettings key={orgId} />
      {role === 'owner' && <ExportOrganizationPanel key={`export-${orgId}`} />}
      {role === 'owner' && <DeleteOrganizationPanel key={`delete-${orgId}`} orgId={orgId} orgName={org.name} />}
    </div>
  );
}

function SettingsForm() {
  const { orgId, org, uid, memberName } = useOrg();
  const c = useDataContext();
  const [name, setName] = useState(org.name);
  const [description, setDescription] = useState(org.description);
  const [timeTracking, setTimeTracking] = useState(org.timeTrackingEnabled);
  /** undefined: logo unchanged; null: logo removed; string: new data URL to save. */
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const logoNow = logo === undefined ? org.logoDataUrl : logo;
  const dirty =
    name.trim() !== org.name ||
    description.trim() !== org.description ||
    timeTracking !== org.timeTrackingEnabled ||
    logo !== undefined;

  const pickLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow choosing the same file again after an error
    if (!file) return;
    setError('');
    setSaved(false);
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
      setError('The logo must be a PNG, JPEG, WebP or GIF image.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError('The logo is too large. Use an image under 85 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/')) {
        setError('That file could not be read as an image.');
        return;
      }
      setLogo(result);
    };
    reader.onerror = () => setError('That file could not be read.');
    reader.readAsDataURL(file);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await o.updateOrganization(c, orgId, {
        name,
        description,
        timeTrackingEnabled: timeTracking,
        ...(logo !== undefined ? { logoDataUrl: logo } : {}),
      });
      await o.logActivity(c, orgId, { type: 'org.settings', summary: 'Organization settings were updated', actorName: memberName(uid) });
      setLogo(undefined);
      setSaved(true);
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5" aria-label="Organization settings">
      <Panel>
        <PanelHeader title="Organization" />
        <div className="space-y-4 p-4">
          <div className="space-y-1.5">
            <label htmlFor="org-name" className={labelCls}>Name</label>
            <input id="org-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="org-description" className={labelCls}>Description</label>
            <textarea
              id="org-description"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-100"
            />
          </div>
          <div className="space-y-2">
            <span className={labelCls}>Logo</span>
            <div className="flex flex-wrap items-center gap-4">
              {logoNow ? (
                <img src={logoNow} alt={`${name || 'Organization'} logo`} className="h-14 w-14 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/10" />
              ) : (
                <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#7a54b8]/15 text-lg font-semibold text-[#5b3a94] dark:text-[#c4a6ee]">
                  {initials(name || org.name)}
                </span>
              )}
              <div className="flex flex-wrap gap-2">
                <label className={`${btnSecondary} cursor-pointer`}>
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />Choose image
                  <input type="file" accept={LOGO_TYPES.join(',')} onChange={pickLogo} className="sr-only" />
                </label>
                {logoNow && (
                  <button type="button" onClick={() => { setLogo(null); setSaved(false); }} className={btnSecondary}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />Remove logo
                  </button>
                )}
              </div>
            </div>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">PNG, JPEG, WebP or GIF, under 85 KB. It is saved with the organization.</p>
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Time tracking" />
        <div className="p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={timeTracking} onChange={(e) => setTimeTracking(e.target.checked)} className="mt-1" />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-white">Allow time tracking on tasks</span>
              <span className="block text-[13px] text-slate-500 dark:text-slate-400">Turn it off to hide timers and time entries. Existing entries are kept.</span>
            </span>
          </label>
        </div>
      </Panel>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {saved && !dirty && <p role="status" className="mr-auto text-sm text-emerald-700 dark:text-emerald-400">Saved.</p>}
        <button type="submit" disabled={busy || !dirty || !name.trim()} className={btnPrimary}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}

const DOMAIN_STATUS: Record<DomainStatus, string> = {
  pending: 'Waiting for the DNS record',
  verified: 'Verified',
  conflict: 'Held by another organization',
  revoked: 'Removed',
};

/**
 * Company email domains. Owners and admins prove a domain with a DNS TXT record, then choose whether people who sign
 * in with a verified address on it may join by themselves. Every change goes through a Cloud Function.
 */
function DomainSettings() {
  const { orgId } = useOrg();
  const domains = useOrgDomains(orgId, true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  /** Runs one change and shows its outcome. Returns false when it failed. */
  const run = async (key: string, action: () => Promise<string>): Promise<boolean> => {
    setBusy(key);
    setError('');
    setNote('');
    try {
      setNote(await action());
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const addDomain = async (e: FormEvent) => {
    e.preventDefault();
    const domain = draft.trim();
    const ok = await run('new', async () => {
      const info = await requestDomainVerification(orgId, domain);
      return info.status === 'verified'
        ? `${info.domain} is already verified.`
        : `Add the TXT record shown below for ${info.domain} at your DNS provider, then press Check. DNS changes can take a while to appear.`;
    });
    if (ok) setDraft('');
  };

  const check = (domain: string) =>
    run(`check:${domain}`, async () => {
      const info = await checkDomainVerification(orgId, domain);
      return info.verified
        ? `${domain} is verified.`
        : `The TXT record for ${domain} is not there yet. Press Check again after your DNS change has spread.`;
    });

  const setAutoJoin = (domain: string, enabled: boolean) =>
    run(`auto:${domain}`, async () => {
      await setDomainAutoJoin(orgId, domain, enabled);
      return enabled
        ? `People with a verified @${domain} address can now join by themselves.`
        : `Joining by @${domain} is off.`;
    });

  const revoke = (domain: string) => {
    if (!window.confirm(`Stop using ${domain} for this organization? Joining by that domain stops at once.`)) return;
    void run(`revoke:${domain}`, async () => {
      await revokeDomain(orgId, domain);
      return `${domain} was removed.`;
    });
  };

  const rows = (domains.data ?? []).filter((d) => d.status !== 'revoked');

  return (
    <Panel>
      <PanelHeader title="Company email domains" />
      <div className="space-y-4 p-4">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">
          Prove that the organization owns a domain, such as acme.com, by adding a DNS record. Then people who sign in with a verified address on that domain can join by themselves as members. Public providers such as gmail.com cannot be added.
        </p>

        {domains.error && <Failed error={domains.error} />}
        {!domains.loading && !domains.error && rows.length === 0 && (
          <p className="text-sm text-slate-500 dark:text-slate-400">No company domains yet.</p>
        )}

        {rows.length > 0 && (
          <ul className="divide-y divide-slate-200 dark:divide-white/10">
            {rows.map((d) => (
              <li key={d.domain} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-semibold text-slate-900 dark:text-white">{d.domain}</span>
                  <span className="text-[12px] text-slate-500 dark:text-slate-400">{DOMAIN_STATUS[d.status]}</span>
                </div>

                {d.status === 'pending' && (
                  <dl className="grid gap-1 text-[13px] sm:grid-cols-[auto_1fr] sm:gap-x-3">
                    <dt className="text-slate-500 dark:text-slate-400">TXT name</dt>
                    <dd><code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-[12px] dark:bg-white/10">{`_taskmate-verification.${d.domain}`}</code></dd>
                    <dt className="text-slate-500 dark:text-slate-400">TXT value</dt>
                    <dd><code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-[12px] dark:bg-white/10">{d.token ? `taskmate-verification=${d.token}` : 'Request the record again'}</code></dd>
                  </dl>
                )}

                {d.status === 'conflict' && (
                  <p className="text-[13px] text-slate-500 dark:text-slate-400">Another organization has verified this domain, so it cannot be used here.</p>
                )}

                {d.status === 'verified' && (
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={d.autoJoin}
                      disabled={busy !== null}
                      onChange={(e) => setAutoJoin(d.domain, e.target.checked)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900 dark:text-white">Let people with this domain join by themselves</span>
                      <span className="block text-[13px] text-slate-500 dark:text-slate-400">Off until you turn it on. Anyone who joins this way becomes a member, and you can change their role afterwards.</span>
                    </span>
                  </label>
                )}

                <div className="flex flex-wrap gap-2">
                  {d.status === 'pending' && (
                    <button type="button" onClick={() => check(d.domain)} disabled={busy !== null} className={btnSecondary}>
                      {busy === `check:${d.domain}` ? 'Checking…' : 'Check'}
                    </button>
                  )}
                  <button type="button" onClick={() => revoke(d.domain)} disabled={busy !== null} className={btnSecondary}>
                    {busy === `revoke:${d.domain}` ? 'Removing…' : 'Remove domain'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addDomain} className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10" aria-label="Add a company domain">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label htmlFor="org-domain-new" className={labelCls}>Company email domain</label>
            <input
              id="org-domain-new"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="acme.com"
              autoComplete="off"
              spellCheck={false}
              className={inputCls}
            />
          </div>
          <button type="submit" disabled={busy !== null || !draft.trim()} className={btnPrimary}>{busy === 'new' ? 'Adding…' : 'Add domain'}</button>
        </form>

        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {note && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{note}</p>}
      </div>
    </Panel>
  );
}

const hoursText = (minutes: number) => String(Math.round((minutes / 60) * 100) / 100);
/** Parses hours typed by a person ("7.5", "7,5") into whole minutes, or null when it is not a number of hours. */
const hoursToMinutes = (text: string): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n * 60) : null;
};

/** The working day, overtime and budget limits. Owners and admins only; the rules check the shape of the policy. */
function TimePolicyForm() {
  const { orgId, policy, uid, memberName } = useOrg();
  const c = useDataContext();
  const [standard, setStandard] = useState(hoursText(policy.standardDayMinutes));
  const [overtimeOn, setOvertimeOn] = useState(policy.overtimeAllowed);
  const [overtimeMax, setOvertimeMax] = useState(hoursText(policy.overtimeMaxMinutesPerDay));
  const [roles, setRoles] = useState<o.OrgRole[]>(policy.overtimeRoles);
  const [budgetCap, setBudgetCap] = useState(hoursText(policy.managerBudgetIncreaseMinutes));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    const std = hoursToMinutes(standard);
    const max = hoursToMinutes(overtimeMax);
    const cap = hoursToMinutes(budgetCap);
    if (std === null || std < 60 || std > 1440) { setError('The standard day is between 1 and 24 hours.'); return; }
    if (max === null || max > 720) { setError('Overtime is at most 12 hours a day.'); return; }
    if (cap === null || cap > 10_000_000) { setError('The budget allowance is too large.'); return; }
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await o.setTimePolicy(c, orgId, {
        standardDayMinutes: std,
        overtimeAllowed: overtimeOn,
        overtimeMaxMinutesPerDay: max,
        overtimeRoles: roles,
        managerBudgetIncreaseMinutes: cap,
      });
      await o.logActivity(c, orgId, { type: 'org.settings', summary: 'The working day and overtime were updated', actorName: memberName(uid) });
      setSaved(true);
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5" aria-label="Working day and overtime">
      <Panel>
        <PanelHeader title="Working day and overtime" />
        <div className="space-y-4 p-4">
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            Time on tasks counts toward each person&apos;s day. Time past the standard day is overtime, and it is logged only where this policy allows it.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="policy-standard" className={labelCls}>Standard day (hours)</label>
              <input id="policy-standard" type="number" min={1} max={24} step={0.25} value={standard} onChange={(e) => setStandard(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="policy-overtime-max" className={labelCls}>Most overtime a day (hours)</label>
              <input id="policy-overtime-max" type="number" min={0} max={12} step={0.25} value={overtimeMax} onChange={(e) => setOvertimeMax(e.target.value)} className={inputCls} />
            </div>
          </div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={overtimeOn} onChange={(e) => setOvertimeOn(e.target.checked)} className="mt-1" />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-white">Allow overtime</span>
              <span className="block text-[13px] text-slate-500 dark:text-slate-400">Off until you turn it on. Only the roles below may log it, and only up to the daily limit.</span>
            </span>
          </label>
          <fieldset className="space-y-2">
            <legend className={labelCls}>Roles that may log overtime</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {o.ORG_ROLES.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={roles.includes(r)}
                    onChange={(e) => setRoles((prev) => (e.target.checked ? [...prev.filter((x) => x !== r), r] : prev.filter((x) => x !== r)))}
                  />
                  {ROLE_LABEL[r]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <label htmlFor="policy-budget" className={labelCls}>Budget increase a project manager may make in one change (hours)</label>
            <input id="policy-budget" type="number" min={0} max={10000} step={0.5} value={budgetCap} onChange={(e) => setBudgetCap(e.target.value)} className={inputCls} />
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              Owners and admins set any project budget. Other project managers can raise a budget by at most this much at a time, and only owners and admins can remove one. Zero means they cannot set or raise it.
            </p>
          </div>
        </div>
      </Panel>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {saved && <p role="status" className="mr-auto text-sm text-emerald-700 dark:text-emerald-400">Saved.</p>}
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving…' : 'Save working day'}</button>
      </div>
    </form>
  );
}
