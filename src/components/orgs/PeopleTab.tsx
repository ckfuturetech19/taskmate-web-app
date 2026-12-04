import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, KeyRound, LogOut, Mail, Trash2 } from 'lucide-react';
import { Panel, PanelHeader, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import * as o from '@/data/orgsRepo';
import { useDataContext, useJoinCodes, useOrgInvites, useProjects, useTeams } from '@/hooks/useOrgs';
import { ROLE_DESCRIPTION, ROLE_LABEL, assignableRoles, canChangeRoleOf, canRemoveMember } from '@/lib/orgLogic';
import { useOrg } from './orgContext';
import { Avatar, Failed, LoadingRows, RoleBadge, label as labelCls, select } from './shared';
import { friendly, shortDate } from './format';

type Changeable = Exclude<o.OrgRole, 'owner'>;
const ROLE_ORDER: Record<o.OrgRole, number> = { owner: 0, admin: 1, hr: 2, manager: 3, member: 4, guest: 5 };
const CODE_DAYS = [1, 7, 30] as const;

/**
 * The member directory. Everyone sees who is in the organization. Owners and admins also change roles,
 * remove members, invite by email and create join codes. The rules enforce every one of these checks.
 */
export default function PeopleTab() {
  const { orgId, role, uid, manage, members, memberName } = useOrg();
  const c = useDataContext();
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [removing, setRemoving] = useState<o.OrgMember | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const needle = search.trim().toLowerCase();
  const shown = members
    .filter((m) => !needle || memberName(m.uid).toLowerCase().includes(needle))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || memberName(a.uid).localeCompare(memberName(b.uid)));

  const changeRole = async (m: o.OrgMember, next: Changeable) => {
    if (!c || next === m.role) return;
    setBusyUid(m.uid);
    setError('');
    setNotice('');
    try {
      await o.setMemberRole(c, orgId, m.uid, next);
      await o.logActivity(c, orgId, { type: 'member.role', summary: `${memberName(m.uid)} is now ${ROLE_LABEL[next]}`, actorName: memberName(uid) });
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel>
            <PanelHeader
              title={`Members · ${members.length}`}
              action={<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people" aria-label="Search people" className={`${inputCls} h-9 max-w-[200px]`} />}
            />
            {shown.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No one matches “{search.trim()}”.</p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {shown.map((m) => (
                  <MemberRow
                    key={m.uid}
                    member={m}
                    isMe={m.uid === uid}
                    actorRole={role}
                    name={memberName(m.uid)}
                    busy={busyUid === m.uid}
                    onRole={(next) => changeRole(m, next)}
                    onRemove={() => setRemoving(m)}
                  />
                ))}
              </ul>
            )}
            <details className="border-t border-slate-200 px-4 py-3 dark:border-white/10">
              <summary className="cursor-pointer text-[13px] font-medium text-slate-600 dark:text-slate-300">What each role can do</summary>
              <dl className="mt-3 space-y-2">
                {(Object.keys(ROLE_LABEL) as o.OrgRole[]).map((r) => (
                  <div key={r}>
                    <dt className="text-sm font-medium text-slate-900 dark:text-white">{ROLE_LABEL[r]}</dt>
                    <dd className="text-[13px] text-slate-600 dark:text-slate-300">{ROLE_DESCRIPTION[r]}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </Panel>
          <ProfilePanel />
        </div>

        {manage && (
          <aside className="space-y-5">
            <Panel>
              <PanelHeader title="Invite by email" />
              <InviteForm />
            </Panel>
            <Panel>
              <PanelHeader title="Pending invitations" />
              <PendingInvites />
            </Panel>
            <Panel>
              <PanelHeader title="Join codes" />
              <JoinCodes />
            </Panel>
          </aside>
        )}
      </div>

      {removing && (
        <RemoveMemberDialog
          member={removing}
          onClose={() => setRemoving(null)}
          onDone={(message) => { setNotice(message); setRemoving(null); }}
        />
      )}
    </div>
  );
}

function MemberRow({ member, isMe, actorRole, name, busy, onRole, onRemove }: {
  member: o.OrgMember;
  isMe: boolean;
  actorRole: o.OrgRole;
  name: string;
  busy: boolean;
  onRole: (next: Changeable) => void;
  onRemove: () => void;
}) {
  const canChange = !isMe && canChangeRoleOf(actorRole, member.role);
  const canRemove = !isMe && canRemoveMember(actorRole, member.role, false);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-slate-900 dark:text-white">
          {name}
          {isMe && <span className="ml-1.5 text-[12px] font-normal text-slate-500 dark:text-slate-400">(you)</span>}
        </p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">Joined {shortDate(member.joinedAt) || 'recently'}</p>
      </div>
      {canChange ? (
        <div className="w-40">
          <select aria-label={`Role of ${name}`} value={member.role} disabled={busy} onChange={(e) => onRole(e.target.value as Changeable)} className={select}>
            {assignableRoles(actorRole).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </div>
      ) : (
        <RoleBadge role={member.role} />
      )}
      {canRemove && (
        <button type="button" onClick={onRemove} disabled={busy} className="inline-flex items-center gap-1 text-[13px] text-slate-600 hover:text-red-600 disabled:opacity-50 dark:text-slate-300">
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Remove
        </button>
      )}
    </li>
  );
}

/** The signed-in person's own name in this organization, and leaving it. */
function ProfilePanel() {
  const { orgId, org, role, uid, members } = useOrg();
  const c = useDataContext();
  const navigate = useNavigate();
  const me = members.find((m) => m.uid === uid);
  const saved = me?.displayName ?? '';
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shown = draft ?? saved;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      await o.setMyDisplayName(c, orgId, shown);
      setDraft(null);
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    if (!c || !window.confirm(`Leave ${org.name}? You lose access to its projects and tasks. Your personal tasks are not affected. Teams and projects keep your name until an admin removes you from them.`)) return;
    setBusy(true);
    setError('');
    try {
      await o.leaveOrganization(c, orgId);
      navigate('/orgs', { replace: true });
    } catch (err) {
      setError(friendly(err));
      setBusy(false);
    }
  };

  return (
    <Panel>
      <PanelHeader title="Your name here" />
      <form onSubmit={save} className="space-y-2 px-4 py-4" aria-label="Your name in this organization">
        <label htmlFor="my-display-name" className={labelCls}>Name shown to people in {org.name}</label>
        <div className="flex gap-2">
          <input id="my-display-name" value={shown} maxLength={80} onChange={(e) => setDraft(e.target.value)} className={inputCls} />
          <button type="submit" disabled={busy || !shown.trim() || shown === saved} className={btnSecondary}>Save</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-white/10">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Your role is {ROLE_LABEL[role]}.</p>
        {role === 'owner' ? (
          <p className="text-[13px] text-slate-500 dark:text-slate-400">Owners cannot leave yet: ownership transfer is not available.</p>
        ) : (
          <button type="button" onClick={leave} disabled={busy} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-red-600 hover:underline disabled:opacity-50 dark:text-red-400">
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />Leave organization
          </button>
        )}
      </div>
    </Panel>
  );
}

/** Shown when an invitation was saved but its email did not go out because no mail provider is set up yet. */
const NOT_SET_UP_NOTE = 'No email was sent, because email delivery is not set up yet. They will see it under Organizations once they sign in with this address and verify it, or you can share the organization\'s join code.';
/** Shown when the mail provider was set up but rejected or dropped this email. */
const FAILED_NOTE = 'The invitation is saved, but its email could not be delivered just now. They will still see it under Organizations once they sign in with this address and verify it, or you can share the organization\'s join code. Use Resend link later to try again.';

/** The note for an invitation whose email did not go out. */
function inviteEmailNote(status: o.InviteEmailStatus): string {
  return status === 'failed' ? FAILED_NOTE : NOT_SET_UP_NOTE;
}

function InviteForm() {
  const { orgId, org, role, uid, memberName } = useOrg();
  const c = useDataContext();
  const roles = assignableRoles(role);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Changeable>('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [sentNote, setSentNote] = useState('');

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    setBusy(true);
    setError('');
    setSent('');
    try {
      const address = o.normalizeEmail(email);
      const res = await o.inviteByEmail(c, { orgId, orgName: org.name, email: address, role: inviteRole, invitedByName: memberName(uid) });
      setSentNote(res.emailStatus === 'sent' ? '' : inviteEmailNote(res.emailStatus));
      setSent(address);
      setEmail('');
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="space-y-3 p-4" aria-label="Invite by email">
      <p className="text-[13px] text-slate-500 dark:text-slate-400">They join when they sign in with this address and have verified it.</p>
      <div className="space-y-1.5">
        <label htmlFor="invite-email" className={labelCls}>Email</label>
        <input id="invite-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={inputCls} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="invite-role" className={labelCls}>Role</label>
        <select id="invite-role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as Changeable)} className={select}>
          {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {sent && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">Invitation created for {sent}.{sentNote ? ` ${sentNote}` : ''}</p>}
      <button type="submit" disabled={busy || !email.trim()} className={`${btnPrimary} w-full`}>
        <Mail className="h-4 w-4" aria-hidden="true" />{busy ? 'Sending…' : 'Send invitation'}
      </button>
    </form>
  );
}

function PendingInvites() {
  const { orgId } = useOrg();
  const c = useDataContext();
  const invites = useOrgInvites(orgId, true);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const resend = async (id: string) => {
    setError('');
    setNote('');
    try {
      const res = await o.resendInvite(orgId, id);
      setNote(res.emailStatus === 'sent' ? 'A new link was emailed.' : inviteEmailNote(res.emailStatus));
    } catch (e) {
      setError(friendly(e));
    }
  };

  const revoke = async (id: string) => {
    if (!c) return;
    setError('');
    try {
      await o.revokeInvite(c, orgId, id);
    } catch (e) {
      setError(friendly(e));
    }
  };

  if (invites.loading) return <LoadingRows rows={2} />;
  if (invites.error) return <div className="p-4"><Failed error={invites.error} /></div>;
  if (invites.data.length === 0) return <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No pending invitations.</p>;

  return (
    <>
      {error && <p role="alert" className="px-4 pt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {note && <p role="status" className="px-4 pt-3 text-sm text-emerald-700 dark:text-emerald-400">{note}</p>}
      <ul className="divide-y divide-slate-200 dark:divide-white/10">
        {invites.data.map((inv) => (
          <li key={inv.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-slate-900 dark:text-white">{inv.email}</p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                {ROLE_LABEL[inv.role]} · invited {shortDate(inv.createdAt) || 'recently'}{inv.invitedByName ? ` by ${inv.invitedByName}` : ''}{inv.expiresAt ? ` · expires ${shortDate(inv.expiresAt)}` : ''}
              </p>
            </div>
            <button type="button" onClick={() => resend(inv.id)} className="text-[13px] text-slate-600 hover:text-[#5b3a94] dark:text-slate-300">Send again</button>
            <button type="button" onClick={() => revoke(inv.id)} className="text-[13px] text-slate-600 hover:text-red-600 dark:text-slate-300">Revoke</button>
          </li>
        ))}
      </ul>
    </>
  );
}

function JoinCodes() {
  const { orgId, role } = useOrg();
  const c = useDataContext();
  const codes = useJoinCodes(orgId, true);
  const roles = assignableRoles(role);
  const [codeRole, setCodeRole] = useState<Changeable>('member');
  const [days, setDays] = useState<number>(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const now = Date.now();
  const live = codes.data
    .filter((x) => new Date(x.expiresAt).getTime() > now)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const create = async () => {
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      await o.createJoinCode(c, orgId, codeRole, days);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (code: string) => {
    if (!c) return;
    setError('');
    try {
      await o.revokeJoinCode(c, code);
    } catch (e) {
      setError(friendly(e));
    }
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
    } catch {
      setError('Could not copy. Select the code and copy it yourself.');
    }
  };

  return (
    <div className="space-y-3 p-4">
      <p className="text-[13px] text-slate-500 dark:text-slate-400">Anyone with a code can join with its role until it expires.</p>
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Role for the new code" value={codeRole} onChange={(e) => setCodeRole(e.target.value as Changeable)} className={select}>
          {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
        <select aria-label="Days the code stays valid" value={days} onChange={(e) => setDays(Number(e.target.value))} className={select}>
          {CODE_DAYS.map((d) => <option key={d} value={d}>{d === 1 ? '1 day' : `${d} days`}</option>)}
        </select>
      </div>
      <button type="button" onClick={create} disabled={busy} className={`${btnSecondary} w-full`}>
        <KeyRound className="h-4 w-4" aria-hidden="true" />{busy ? 'Creating…' : 'Create code'}
      </button>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {codes.loading ? (
        <LoadingRows rows={2} />
      ) : codes.error ? (
        <Failed error={codes.error} />
      ) : live.length === 0 ? (
        <p className="py-2 text-center text-sm text-slate-500 dark:text-slate-400">No live codes.</p>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-white/10">
          {live.map((x) => (
            <li key={x.code} className="flex items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[14px] tracking-widest text-slate-900 dark:text-white">{x.code}</p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">{ROLE_LABEL[x.role]} · expires {shortDate(x.expiresAt)}</p>
              </div>
              <button type="button" onClick={() => copy(x.code)} aria-label={`Copy code ${x.code}`} className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                {copied === x.code ? <span className="text-[12px]">Copied</span> : <Copy className="h-4 w-4" aria-hidden="true" />}
              </button>
              <button type="button" onClick={() => revoke(x.code)} className="text-[13px] text-slate-600 hover:text-red-600 dark:text-slate-300">Revoke</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Shows what removing the member clears, then removes them. Projects and teams are read here, not in the list. */
function RemoveMemberDialog({ member, onClose, onDone }: { member: o.OrgMember; onClose: () => void; onDone: (message: string) => void }) {
  const { orgId, memberName, uid } = useOrg();
  const c = useDataContext();
  const projects = useProjects(orgId, true);
  const teams = useTeams(orgId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = memberName(member.uid);
  const ready = !projects.loading && !teams.loading && !projects.error && !teams.error;
  const inProjects = projects.data.filter((p) => p.memberIds.includes(member.uid) || p.managerId === member.uid);
  const inTeams = teams.data.filter((t) => t.memberIds.includes(member.uid) || t.managerIds.includes(member.uid));

  const remove = async () => {
    if (!c) return;
    setBusy(true);
    setError('');
    try {
      const { failed } = await o.removeMember(c, { orgId, uid: member.uid, projects: projects.data, teams: teams.data });
      await o.logActivity(c, orgId, { type: 'member.removed', summary: `${name} was removed from the organization`, actorName: memberName(uid) });
      onDone(failed
        ? `${name} was removed, but ${failed} clean-up step${failed === 1 ? '' : 's'} failed. Check their projects and teams.`
        : `${name} was removed.`);
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="text-lg font-semibold">Remove {name}?</DialogTitle>
        <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">
          They lose access to the organization. Their personal tasks are not affected.
        </DialogDescription>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
          {!ready ? (
            <li>Checking their projects and teams…</li>
          ) : (
            <>
              <li>{inProjects.length === 0 ? 'Not in any project.' : `Removed from ${inProjects.length} project${inProjects.length === 1 ? '' : 's'}, and unassigned from their tasks there.`}</li>
              <li>{inTeams.length === 0 ? 'Not in any team.' : `Removed from ${inTeams.length} team${inTeams.length === 1 ? '' : 's'}.`}</li>
            </>
          )}
        </ul>
        {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Cancel</button>
          <button
            type="button"
            onClick={remove}
            disabled={busy || !ready}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? 'Removing…' : 'Remove'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
