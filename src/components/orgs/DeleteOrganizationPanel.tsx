import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { Panel, PanelHeader, inputCls } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { useToast } from '@/hooks/use-toast';
import { label as labelCls } from './shared';
import { friendly } from './format';

/**
 * Owners only. Deleting the organization removes it for everyone in it. Typing its exact name confirms it, and the server
 * checks the rest: Org Pro must have ended and no subscription may still be running.
 */
export default function DeleteOrganizationPanel({ orgId, orgName }: { orgId: string; orgName: string }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = orgName.trim();
  const ready = name !== '' && typed.trim() === name;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await o.deleteOrganization(orgId, typed.trim());
      toast({ title: 'Organization deleted', description: `${name} and its records were removed.` });
      navigate('/orgs', { replace: true });
    } catch (err) {
      setError(friendly(err));
      setBusy(false);
    }
  };

  return (
    <Panel className="border-red-500/30">
      <PanelHeader title="Delete organization" />
      <form onSubmit={submit} className="space-y-4 p-5">
        <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
          Deleting removes the organization for everyone in it: its projects, tasks, chat, files, members and invitations. It cannot
          be undone. Billing records are kept for tax purposes.
        </p>
        <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
          Before you delete, cancel Org Pro in this settings page and wait until the paid period ends. Deletion is refused while a
          subscription is still running.
        </p>
        <div className="space-y-1.5">
          <label htmlFor="org-delete-name" className={labelCls}>
            Type {name || 'the organization name'} to confirm
          </label>
          <input
            id="org-delete-name"
            className={inputCls}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        {error && (
          <p role="alert" className="text-[13px] text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!ready || busy}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--status-danger)] px-5 text-[13px] font-semibold text-[var(--status-danger)] transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Deleting...' : 'Delete organization'}
        </button>
      </form>
    </Panel>
  );
}
