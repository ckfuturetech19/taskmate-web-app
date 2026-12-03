import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { currentNotifyEnv, NOTIFY_DISMISSED_KEY, NOTIFY_LATER_DAYS, NOTIFY_LATER_KEY, notifyPromptDue } from '@/lib/notifyPrompt';

/**
 * Asks once for browser notifications. The browser's own prompt appears only after Continue.
 * Dismiss hides it for good; Ask me later hides it for a week.
 */
export default function NotificationPrompt() {
  const [open, setOpen] = useState(() => notifyPromptDue(currentNotifyEnv(), Date.now()));
  if (!open) return null;

  const close = () => setOpen(false);
  const dismiss = () => {
    window.localStorage.setItem(NOTIFY_DISMISSED_KEY, '1');
    close();
  };
  const later = () => {
    window.localStorage.setItem(NOTIFY_LATER_KEY, String(Date.now() + NOTIFY_LATER_DAYS * 86_400_000));
    close();
  };
  const cont = () => {
    close();
    void Notification.requestPermission().catch(() => undefined);
  };

  return (
    <section
      aria-label="Browser notifications"
      className="fixed bottom-4 right-4 z-40 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 shadow-xl"
    >
      <p className="font-medium">Turn on notifications?</p>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">TaskMate can show a browser notification before your events start. You can change this later in Settings.</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={dismiss}>
          Dismiss
        </Button>
        <Button variant="outline" size="sm" onClick={later}>
          Ask me later
        </Button>
        <Button size="sm" onClick={cont}>
          Continue
        </Button>
      </div>
    </section>
  );
}
