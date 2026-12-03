import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Lock, Trash2 } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { useDataContext } from '@/hooks/useOrgs';
import { useOrg } from './orgContext';
import { label as labelCls } from './shared';
import { friendly, initials } from './format';

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
/** Keeps the data URL under the 120 000-character limit the rules and the repository enforce. */
const MAX_LOGO_BYTES = 85_000;

/** Organization name, description, logo and time tracking. Owners and admins only. */
export default function SettingsTab() {
  const { manage, orgId } = useOrg();
  if (!manage) {
    return (
      <Panel>
        <EmptyState icon={Lock} title="Owners and admins manage settings" body="Ask an owner or admin to change the name, logo or time tracking." />
      </Panel>
    );
  }
  return <SettingsForm key={orgId} />;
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
      <p className="text-[12px] text-slate-500 dark:text-slate-400">Deleting an organization is not available yet.</p>
    </form>
  );
}
