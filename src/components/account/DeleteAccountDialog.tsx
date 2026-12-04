import { useState, type FormEvent } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deleteMyAccount } from '@/data/accountRepo';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called once the account is deleted. The page signs out and leaves. */
  onDeleted: () => void;
}

/** Deleting an account is permanent, so the person must type DELETE. The server checks the same word. */
export default function DeleteAccountDialog({ open, onOpenChange, onDeleted }: Props) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = typed.trim() === 'DELETE';

  const close = (next: boolean) => {
    if (busy) return;
    if (!next) {
      setTyped('');
      setError('');
    }
    onOpenChange(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteMyAccount();
      setBusy(false);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'That did not work. Try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This permanently deletes your tasks, notes, reminders, milestones, calendar sync, booking pages and your sign-in. It
              cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-[var(--text-secondary)]">
            <li>If you own an organization, delete it first. Deleting an organization needs its Org Pro and subscription ended.</li>
            <li>
              Teams you created are deleted for everyone in them. Teams you joined simply lose you as a member.
            </li>
            <li>
              A Personal Pro subscription bought on Google Play keeps renewing until you cancel it in Google Play. Deleting your
              account does not cancel it.
            </li>
            <li>Copies in backups are removed in the normal backup cycle.</li>
          </ul>

          <div className="space-y-1.5">
            <label htmlFor="delete-account-confirm" className="text-[13px] font-medium text-[var(--text-primary)]">
              Type DELETE to confirm
            </label>
            <Input
              id="delete-account-confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-[var(--status-danger)]">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="ghost" onClick={() => close(false)} disabled={busy}>
              Keep my account
            </Button>
            <Button
              type="submit"
              disabled={!ready || busy}
              className="bg-[var(--status-danger)] text-white hover:opacity-90"
            >
              {busy ? 'Deleting...' : 'Delete my account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
