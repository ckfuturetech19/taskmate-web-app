import { BellOff, BellRing } from 'lucide-react';
import { unblockSteps, type BrowserKind, type PermissionState } from '@/hooks/useNotificationPermission';

interface Props {
  state: PermissionState;
  browser: BrowserKind;
  onAllow: () => void;
  onRecheck: () => void;
  hasReminder: boolean;
}

/** Explains the notification permission in the context of setting a reminder. No emoji, no jargon. */
const ReminderPermissionNotice = ({ state, browser, onAllow, onRecheck, hasReminder }: Props) => {
  if (state === 'granted' || state === 'checking') return null;

  if (state === 'unsupported') {
    return (
      <p role="status" className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        This browser can't receive TaskMate notifications, so reminders can't be set here. You can set reminders in the TaskMate Android app.
      </p>
    );
  }

  if (state === 'default') {
    return (
      <div role="status" className="flex items-start gap-3 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <BellRing className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="flex-1">
          <p>Reminders need notification permission. Your browser will ask when you set one.</p>
          <button type="button" onClick={onAllow} className="mt-2 rounded-md bg-[#7a54b8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6a47a6]">Allow notifications</button>
        </div>
      </div>
    );
  }

  // denied
  return (
    <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs" data-testid="notifications-blocked">
      <p className="flex items-center gap-2 font-medium text-destructive"><BellOff className="h-4 w-4" aria-hidden="true" /> Notifications are blocked for this site</p>
      <p className="mt-1.5 text-muted-foreground">{hasReminder ? 'Your reminder is kept, but it can\'t be changed until notifications are allowed.' : 'Reminders can\'t be set from the web until you allow notifications.'} To turn them on:</p>
      <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-muted-foreground">
        {unblockSteps(browser).map((s) => <li key={s}>{s}</li>)}
      </ol>
      <button type="button" onClick={onRecheck} className="mt-2 rounded-md border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10">Check again</button>
    </div>
  );
};

export default ReminderPermissionNotice;
