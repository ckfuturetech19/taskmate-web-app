import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Loader2, Plus, UserPlus, Users } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, ErrorNotice, Panel, SkeletonRows, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useMyGroups } from '@/hooks/useGroups';
import { createGroup, joinGroup, MAX_OWNED_GROUPS, normalizeJoinCode } from '@/data/groupsRepo';
import { db } from '@/lib/firebase';
import { toast } from '@/hooks/use-toast';

type Mode = 'create' | 'join' | null;

const Groups = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { entitlement, loading: planLoading } = useEntitlement();
  const { gateFor, handleError } = useUpgradeGate();
  const { groups, loading, error, membershipsAvailable } = useMyGroups();
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const owned = groups.filter((g) => g.ownerId === user?.id).length;
  const canManage = entitlement.isPro;

  const open = (m: Exclude<Mode, null>) => {
    if (!canManage) return gateFor('group.manage', { reason: entitlement.isUnverified ? 'unverified' : 'pro-only' });
    setName(''); setDescription(''); setCode(''); setFormError(''); setMode(m);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true); setFormError('');
    try {
      const c = { db, uid: user.id };
      if (mode === 'create') {
        const id = await createGroup(c, { name, description, ownerName: user.displayName }, owned);
        setMode(null);
        navigate(`/groups/${id}`);
      } else {
        const id = await joinGroup(c, code);
        setMode(null);
        toast({ title: 'Joined the group' });
        navigate(`/groups/${id}`);
      }
    } catch (err) {
      if (handleError(err)) setMode(null);
      else setFormError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const actions = (
    <div className="flex gap-2">
      <button type="button" onClick={() => open('join')} disabled={planLoading} className={btnSecondary}><UserPlus className="h-4 w-4" aria-hidden="true" /><span className="max-sm:sr-only">Join with code</span></button>
      <button type="button" onClick={() => open('create')} disabled={planLoading} className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" /><span className="max-sm:sr-only">New group</span>{!canManage && <span className="ml-0.5 rounded bg-white/20 px-1 text-[10px] font-bold tracking-wide max-sm:hidden">PRO</span>}</button>
    </div>
  );

  return (
    <AppLayout title="Groups" actions={actions}>
      <div className="space-y-4">
        {!membershipsAvailable && (
          <p role="status" className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-[13px] leading-relaxed text-slate-600 dark:border-white/10 dark:bg-[#12121a] dark:text-slate-400">
            Showing the groups you own. Groups you joined are listed in the Android app for now.
          </p>
        )}
        {error ? (
          <ErrorNotice title="Could not load your groups" body={error.message} />
        ) : loading ? (
          <Panel><SkeletonRows rows={3} /></Panel>
        ) : groups.length === 0 ? (
          <Panel>
            <EmptyState icon={Users} title="No groups yet" body="Groups let you share tasks with family, friends or a team. Create one, or join with an invite code. They sync with the TaskMate Android app." action={<div className="flex gap-2">{actions}</div>} />
          </Panel>
        ) : (
          <Panel>
            <ul>
              {groups.map((g) => (
                <li key={g.id} className="border-b border-slate-100 last:border-0 dark:border-white/5">
                  <Link to={`/groups/${g.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#7a54b8]/10 text-sm font-semibold text-[#6a47a6] dark:bg-[#b79cff]/10 dark:text-[#b79cff]" aria-hidden="true">{g.name.charAt(0).toUpperCase() || '?'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">{g.name}</span>
                      <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{g.description || 'No description'}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">{g.ownerId === user?.id ? 'Owner' : 'Member'}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {owned > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">You own {owned} of {MAX_OWNED_GROUPS} groups.</p>}
      </div>

      <Dialog open={!!mode} onOpenChange={(o) => !o && !busy && setMode(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogTitle className="text-lg font-semibold">{mode === 'create' ? 'New group' : 'Join a group'}</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">{mode === 'create' ? 'You become the owner and get an invite code to share.' : 'Enter the 8-character invite code you were given.'}</DialogDescription>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {mode === 'create' ? (
              <>
                <div>
                  <label htmlFor="g-name" className="mb-1.5 block text-sm font-medium">Name</label>
                  <input id="g-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputCls} autoFocus />
                </div>
                <div>
                  <label htmlFor="g-desc" className="mb-1.5 block text-sm font-medium">Description <span className="font-normal text-slate-500">(optional)</span></label>
                  <textarea id="g-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} rows={3} className={`${inputCls} h-auto py-2`} />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="g-code" className="mb-1.5 block text-sm font-medium">Invite code</label>
                <input id="g-code" value={code} onChange={(e) => setCode(normalizeJoinCode(e.target.value).slice(0, 8))} className={`${inputCls} font-mono tracking-[0.25em] uppercase`} placeholder="ABCD2345" autoFocus autoCapitalize="characters" spellCheck={false} />
              </div>
            )}
            {formError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setMode(null)} disabled={busy}>Cancel</button>
              <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{mode === 'create' ? 'Create group' : 'Join group'}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Groups;
