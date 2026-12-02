import { useEffect, useMemo, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { formatDue, parseCapture } from '@/lib/quickCapture';
import { capturedToTask } from '@/lib/captureToTask';
import { clearPendingCapture, readPendingCapture } from '@/lib/pendingCapture';
import { useTaskContext } from '@/contexts/TaskContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { Panel, btnPrimary, btnSecondary } from '@/components/app/kit';
import { toast } from '@/hooks/use-toast';

/**
 * Offers the tasks a visitor typed into the landing-page demo, once they have an account.
 * Nothing is added without a click. On the Free plan tasks cannot be created on the web, so the
 * panel says where they can be added instead of silently dropping them.
 */
const PendingCapturePanel = () => {
  const { entitlement, loading } = useEntitlement();
  const { addTask, tasks } = useTaskContext();
  const { gateFor, handleError } = useUpgradeGate();
  const perm = useNotificationPermission();
  const [pending, setPending] = useState(() => readPendingCapture());
  const [busy, setBusy] = useState(false);

  useEffect(() => { setPending(readPendingCapture()); }, []);
  const parsed = useMemo(() => (pending ? parseCapture(pending.text, new Date(pending.savedAt)) : []), [pending]);

  if (!pending || parsed.length === 0 || loading) return null;

  const dismiss = () => { clearPendingCapture(); setPending(null); };

  const add = async () => {
    if (!entitlement.isPro) return gateFor('task.create', { reason: entitlement.isUnverified ? 'unverified' : 'pro-only' });
    setBusy(true);
    try {
      const allowReminder = perm.state === 'granted';
      for (const [i, c] of parsed.entries()) await addTask(capturedToTask(c, { allowReminder, colorIndex: (tasks.length + i) % 12 }));
      toast({ title: `Added ${parsed.length} ${parsed.length === 1 ? 'task' : 'tasks'}`, description: parsed.some((c) => c.reminder) && !allowReminder ? 'Reminders were skipped because notifications are not allowed in this browser.' : undefined });
      dismiss();
    } catch (e) {
      if (!handleError(e)) toast({ title: 'Could not add the tasks', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="border-[#7a54b8]/30 p-4" >
      <div role="region" aria-label="Tasks from the website">
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">You typed {parsed.length === 1 ? 'a task' : `${parsed.length} tasks`} on the website</h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          {parsed.map((c, i) => (
            <li key={i} className="flex flex-wrap gap-x-2 text-slate-600 dark:text-slate-300">
              <span className="font-medium text-slate-900 dark:text-slate-100">{c.title}</span>
              <span>{formatDue(c)}</span>
              {c.repeat && <span>· {c.repeat}</span>}
            </li>
          ))}
        </ul>
        {!entitlement.isPro && (
          <p className="mt-3 flex items-start gap-2 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            On the Free plan, add these in the TaskMate Android app. Adding tasks on the web is part of Pro.
          </p>
        )}
        <div className="mt-3 flex gap-2">
          <button type="button" className={btnPrimary} onClick={() => void add()} disabled={busy}>{entitlement.isPro ? (busy ? 'Adding…' : `Add ${parsed.length === 1 ? 'task' : `${parsed.length} tasks`}`) : 'About Pro'}</button>
          <button type="button" className={btnSecondary} onClick={dismiss} disabled={busy}>Dismiss</button>
        </div>
      </div>
    </Panel>
  );
};

export default PendingCapturePanel;
