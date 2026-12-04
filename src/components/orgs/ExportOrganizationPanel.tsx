import { useState } from 'react';
import { Download } from 'lucide-react';
import { Panel, PanelHeader, btnSecondary } from '@/components/app/kit';
import { exportOrganization } from '@/data/orgsRepo';
import { downloadJson, fileDate } from '@/lib/downloadJson';
import { useOrg } from './orgContext';
import { friendly } from './format';

/** The owner's download of the organization's records as JSON. Invitation links and join codes are left out. */
export default function ExportOrganizationPanel() {
  const { orgId } = useOrg();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setDone(false);
    setError('');
    try {
      const data = await exportOrganization(orgId);
      downloadJson(`taskmate-organization-${fileDate()}.json`, data);
      setDone(true);
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <PanelHeader title="Download organization data" />
      <div className="space-y-3 p-4">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">
          A JSON copy of this organization&apos;s records: its settings, members, projects, tasks, time entries, leave and attendance,
          chat and audit log. Files attached to tasks and chat are not included, but their names and sizes are. Invitation links and
          join codes are not included.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={download} disabled={busy} className={btnSecondary}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {busy ? 'Preparing…' : 'Download data'}
          </button>
          {done && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">Your download has started.</p>}
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </Panel>
  );
}
