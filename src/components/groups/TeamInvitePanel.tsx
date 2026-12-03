import { useState, type KeyboardEvent } from 'react';
import { Copy, RefreshCw, X } from 'lucide-react';
import { btnPrimary, btnSecondary, inputCls, Panel, PanelHeader } from '@/components/app/kit';
import { isValidEmail } from '@/lib/teamPeople';

interface Props {
  /** The signed-in user owns the team. */
  isOwner: boolean;
  joinCode: string;
  linkEnabled: boolean;
  invitedEmails: string[];
  onSetLinkEnabled: (on: boolean) => void;
  onResetCode: () => void;
  onSaveEmails: (emails: string[]) => void;
}

/**
 * Invite people to a team. The invite link is off until the owner turns it on. Email invites are
 * saved for the team; sending the email is not set up yet, so each saved invite says so.
 */
const TeamInvitePanel = ({ isOwner, joinCode, linkEnabled, invitedEmails, onSetLinkEnabled, onResetCode, onSaveEmails }: Props) => {
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const addDraft = () => {
    const value = draft.trim().replace(/[,;]+$/, '');
    if (!value) return;
    if (!isValidEmail(value)) {
      setError(`"${value}" is not an email address.`);
      return;
    }
    const email = value.toLowerCase();
    setError(null);
    setDraft('');
    setPending((list) => (list.includes(email) || invitedEmails.includes(email) ? list : [...list, email]));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || e.key === ' ') {
      e.preventDefault();
      addDraft();
    }
  };

  const draftValid = isValidEmail(draft);
  const canSave = pending.length > 0 || draftValid;

  const save = () => {
    const list = [...pending, ...(draftValid ? [draft.trim().toLowerCase()] : [])];
    setPending([]);
    setDraft('');
    setError(null);
    onSaveEmails([...invitedEmails, ...list]);
  };

  const copy = async () => {
    if (!joinCode) return;
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the code is still on screen */
    }
  };

  return (
    <Panel className="p-4 sm:p-5">
      <PanelHeader title="Invite people" />

      <section aria-labelledby="invite-link-heading" className="mt-3">
        <h3 id="invite-link-heading" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Invite link</h3>
        {linkEnabled ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[15px] tracking-[0.2em] text-slate-900 dark:text-slate-100" data-testid="join-code">{joinCode || '—'}</span>
            <button type="button" className={btnSecondary} onClick={copy} disabled={!joinCode} aria-label="Copy invite code">
              <Copy className="h-4 w-4" aria-hidden="true" />{copied ? 'Copied' : 'Copy'}
            </button>
            {isOwner && (
              <>
                <button type="button" className={btnSecondary} onClick={onResetCode}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />Reset code
                </button>
                <button type="button" className={btnSecondary} onClick={() => onSetLinkEnabled(false)}>Turn off</button>
              </>
            )}
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="text-[13px] text-slate-600 dark:text-slate-400">The invite link is off. Turn it on to show the code to the people you invite.</p>
            {isOwner && <button type="button" className={btnPrimary} onClick={() => onSetLinkEnabled(true)}>Turn on link</button>}
          </div>
        )}
        {!isOwner && <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">Only the team owner can change invites.</p>}
      </section>

      {isOwner && (
        <section aria-labelledby="invite-email-heading" className="mt-6 border-t border-slate-100 pt-5 dark:border-white/5">
          <h3 id="invite-email-heading" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Invite by email</h3>
          <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">They join as members. Admin roles come with team roles.</p>

          <div className="mt-3 flex gap-2">
            <input
              type="email"
              inputMode="email"
              value={draft}
              onChange={(e) => { setDraft(e.target.value); if (error) setError(null); }}
              onKeyDown={onKeyDown}
              onBlur={() => { if (isValidEmail(draft)) addDraft(); }}
              placeholder="name@company.com"
              aria-label="Email address to invite"
              aria-invalid={!!error}
              aria-describedby={error ? 'invite-email-error' : undefined}
              className={inputCls}
              data-testid="invite-email-input"
            />
          </div>
          {error && <p id="invite-email-error" role="alert" className="mt-2 text-[13px] text-rose-600 dark:text-rose-400">{error}</p>}

          {pending.length > 0 && (
            <ul aria-label="Emails to invite" className="mt-3 flex flex-wrap gap-1.5">
              {pending.map((email) => (
                <li key={email} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-1 text-[12px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">
                  {email}
                  <button type="button" aria-label={`Remove ${email}`} onClick={() => setPending((l) => l.filter((x) => x !== email))} className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10">
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={btnPrimary} disabled={!canSave} onClick={save}>Save invites</button>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">Email sending is not set up yet. Saved invites are kept for the team.</p>
          </div>

          {invitedEmails.length > 0 && (
            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Saved invites</p>
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/5" data-testid="saved-invites">
                {invitedEmails.map((email) => (
                  <li key={email} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate text-slate-800 dark:text-slate-200">{email}</span>
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">Not emailed</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </Panel>
  );
};

export default TeamInvitePanel;
