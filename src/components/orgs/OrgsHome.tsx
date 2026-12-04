import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendEmailVerification } from 'firebase/auth';
import { Building2, ChevronRight, KeyRound, MailCheck, Plus } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import * as o from '@/data/orgsRepo';
import { joinByEmailDomain } from '@/data/orgsDomains';
import { INVITE_TOKEN_KEY } from '@/lib/orgInvite';
import { useDataContext, useMyInvites, useMyOrgs } from '@/hooks/useOrgs';
import { formatFirebaseError } from '@/lib/authErrors';
import { ROLE_LABEL } from '@/lib/orgLogic';
import { auth } from '@/lib/firebase';
import { Avatar, Failed, LoadingRows, RoleBadge, label as labelCls } from './shared';
import { friendly, shortDate } from './format';
import NotificationBell from './NotificationBell';

/** The organizations you belong to, your invitations, and the way to create or join one. */
export default function OrgsHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const c = useDataContext();
  const mine = useMyOrgs();
  const invites = useMyInvites();
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [, setTick] = useState(0);
  const [acting, setActing] = useState<string | null>(null);
  const [actError, setActError] = useState('');
  const [joinNote, setJoinNote] = useState('');

  // Invitations need a verified address. The flag is read on each render; "I have verified" reloads it.
  const verified = !!auth.currentUser?.emailVerified;
  const needsVerify = !!user?.email && !verified;
  const displayName = user?.displayName || user?.name || 'Member';

  // An invitation link opened while signed out waits in this tab. Once the person is signed in, finish it here.
  useEffect(() => {
    if (user && sessionStorage.getItem(INVITE_TOKEN_KEY)) navigate('/orgs/invite', { replace: true });
    // `navigate` is stable for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // A verified company address joins its organization by itself, when its owners turned that on. Quiet when nothing matches.
  useEffect(() => {
    if (!c || !verified) return;
    joinByEmailDomain()
      .then((r) => { if (r.joined) setJoinNote('You joined an organization that uses your company email address.'); })
      .catch(() => undefined);
  }, [c, verified]);

  const resend = async () => {
    if (!auth.currentUser) return;
    setSending(true);
    setVerifyNote('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyNote('We sent a verification link to your email. Open it, then press “I have verified”.');
    } catch (e) {
      setVerifyNote(formatFirebaseError(e));
    } finally {
      setSending(false);
    }
  };

  const recheck = async () => {
    if (!auth.currentUser) return;
    setChecking(true);
    setVerifyNote('');
    try {
      await auth.currentUser.reload();
      setTick((t) => t + 1);
      if (!auth.currentUser.emailVerified) setVerifyNote('Your email is not verified yet. Open the link we sent, then try again.');
    } catch (e) {
      setVerifyNote(formatFirebaseError(e));
    } finally {
      setChecking(false);
    }
  };

  const accept = async (inv: o.OrgInvite) => {
    if (!c) return;
    setActing(inv.id);
    setActError('');
    try {
      await o.acceptInvite(c, inv, displayName);
      navigate(`/orgs/${inv.orgId}`);
    } catch (e) {
      setActError(friendly(e));
      setActing(null);
    }
  };

  const decline = async (inv: o.OrgInvite) => {
    if (!c) return;
    setActing(inv.id);
    setActError('');
    try {
      await o.declineInvite(c, inv);
    } catch (e) {
      setActError(friendly(e));
    } finally {
      setActing(null);
    }
  };

  return (
    <AppLayout
      title="Organizations"
      actions={(
        <>
          <button type="button" onClick={() => setJoining(true)} className={btnSecondary}><KeyRound className="h-4 w-4" aria-hidden="true" />Join with code</button>
          <button type="button" onClick={() => setCreating(true)} className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" />New organization</button>
          <NotificationBell />
        </>
      )}
    >
      <div className="space-y-5">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          An organization is a shared workspace with its own departments, teams, projects and people. Your personal tasks are not changed.
        </p>

        {joinNote && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{joinNote}</p>}

        {needsVerify && (
          <section role="region" aria-label="Verify your email" className="space-y-3 rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">
            <p className="font-semibold">Verify your email to accept invitations</p>
            <p>Invitations are sent to an email address, and you can accept one only with a verified address.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={resend} disabled={sending} className={btnSecondary}><MailCheck className="h-4 w-4" aria-hidden="true" />{sending ? 'Sending…' : 'Send verification email'}</button>
              <button type="button" onClick={recheck} disabled={checking} className={btnSecondary}>{checking ? 'Checking…' : 'I have verified'}</button>
            </div>
            {verifyNote && <p role="status" className="text-[13px]">{verifyNote}</p>}
          </section>
        )}

        <Panel>
          <PanelHeader title="Your organizations" />
          {mine.loading ? (
            <LoadingRows rows={3} />
          ) : mine.error ? (
            <div className="p-4"><Failed error={mine.error} /></div>
          ) : mine.data.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="You are not in an organization yet"
              body="Create one for your team, or join one with an invite code from its owner or admin."
              action={(
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => setCreating(true)} className={btnPrimary}>New organization</button>
                  <button type="button" onClick={() => setJoining(true)} className={btnSecondary}>Join with code</button>
                </div>
              )}
            />
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/10">
              {mine.data.map(({ org, role }) => (
                <li key={org.id}>
                  <Link to={`/orgs/${org.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-white/5">
                    {org.logoDataUrl ? (
                      <img src={org.logoDataUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
                    ) : (
                      <Avatar name={org.name} className="h-9 w-9 rounded-lg text-[12px]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{org.name}</p>
                      {org.description && <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{org.description}</p>}
                    </div>
                    <RoleBadge role={role} />
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Invitations" />
          {actError && <p role="alert" className="px-4 pt-3 text-sm text-red-600 dark:text-red-400">{actError}</p>}
          {needsVerify ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">Verify your email to see invitations sent to it.</p>
          ) : invites.loading ? (
            <LoadingRows rows={2} />
          ) : invites.error ? (
            <div className="p-4"><Failed error={invites.error} /></div>
          ) : invites.data.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No pending invitations.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/10">
              {invites.data.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{inv.orgName}</p>
                    <p className="text-[13px] text-slate-500 dark:text-slate-400">
                      Join as {ROLE_LABEL[inv.role]}{inv.invitedByName ? ` · invited by ${inv.invitedByName}` : ''}{inv.createdAt ? ` · ${shortDate(inv.createdAt)}` : ''}
                    </p>
                  </div>
                  <button type="button" onClick={() => decline(inv)} disabled={acting === inv.id} className={btnSecondary}>Decline</button>
                  <button type="button" onClick={() => accept(inv)} disabled={acting === inv.id} className={btnPrimary}>{acting === inv.id ? 'Working…' : 'Accept'}</button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <p className="text-[13px] text-slate-500 dark:text-slate-400">
          Looking for the work assigned to you? <Link to="/my-work" className="font-medium text-[#5b3a94] hover:underline dark:text-[#c4a6ee]">Open My work</Link>.
        </p>
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle className="text-lg font-semibold">New organization</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">You become its owner. You can add people and teams next.</DialogDescription>
          <CreateOrgForm displayName={displayName} onCreated={(id) => navigate(`/orgs/${id}`)} />
        </DialogContent>
      </Dialog>

      <Dialog open={joining} onOpenChange={setJoining}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle className="text-lg font-semibold">Join with an invite code</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">Ask an owner or admin for an 8-character code.</DialogDescription>
          <JoinOrgForm displayName={displayName} onJoined={(id) => navigate(`/orgs/${id}`)} />
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

function CreateOrgForm({ displayName, onCreated }: { displayName: string; onCreated: (orgId: string) => void }) {
  const c = useDataContext();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ownerName, setOwnerName] = useState(displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      const id = await o.createOrganization(c, { name, description, ownerName });
      onCreated(id);
    } catch (err) {
      setError(friendly(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-4" aria-label="New organization">
      <div className="space-y-1.5">
        <label htmlFor="org-new-name" className={labelCls}>Name</label>
        <input id="org-new-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="org-new-desc" className={labelCls}>Description (optional)</label>
        <input id="org-new-desc" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="org-new-owner" className={labelCls}>Your name in it</label>
        <input id="org-new-owner" maxLength={80} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={inputCls} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={busy || !name.trim()} className={btnPrimary}>{busy ? 'Creating…' : 'Create organization'}</button>
      </div>
    </form>
  );
}

function JoinOrgForm({ displayName, onJoined }: { displayName: string; onJoined: (orgId: string) => void }) {
  const c = useDataContext();
  const [code, setCode] = useState('');
  const [name, setName] = useState(displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      const orgId = await o.joinWithCode(c, code, name);
      onJoined(orgId);
    } catch (err) {
      setError(friendly(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-4" aria-label="Join with an invite code">
      <div className="space-y-1.5">
        <label htmlFor="org-join-code" className={labelCls}>Invite code</label>
        <input
          id="org-join-code"
          required
          maxLength={12}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD2345"
          className={`${inputCls} font-mono tracking-widest`}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="org-join-name" className={labelCls}>Your name in it</label>
        <input id="org-join-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={busy || !code.trim()} className={btnPrimary}>{busy ? 'Joining…' : 'Join'}</button>
      </div>
    </form>
  );
}
