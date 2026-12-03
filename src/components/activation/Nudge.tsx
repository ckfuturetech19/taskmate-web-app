import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import { dismissNudge } from '@/data/onboardingRepo';
import { useOnboardingAnswers } from '@/hooks/useOnboarding';

interface NudgeProps {
  uid: string | null;
  /** Saved on user_profiles, so a dismissed nudge stays dismissed after a reload. */
  nudgeKey: string;
  title: string;
  body: string;
  action?: ReactNode;
}

/**
 * A dismissible banner for a real next step. It stays hidden until the saved answers load,
 * and once the user has dismissed it (the key is in dismissedNudges).
 */
export default function Nudge({ uid, nudgeKey, title, body, action }: NudgeProps) {
  const { answers, loaded } = useOnboardingAnswers(uid);
  const [hiding, setHiding] = useState(false);
  if (!uid || !loaded || hiding || answers.dismissedNudges?.includes(nudgeKey)) return null;

  const dismiss = () => {
    setHiding(true);
    dismissNudge(uid, nudgeKey).catch(() => {
      setHiding(false);
      toast('Could not save that. Try again.');
    });
  };

  return (
    <section aria-label={title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#12121a]">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
        <p className="text-sm text-slate-600 dark:text-slate-400">{body}</p>
        {action && <div className="pt-1">{action}</div>}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={`Dismiss: ${title}`}
        className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
