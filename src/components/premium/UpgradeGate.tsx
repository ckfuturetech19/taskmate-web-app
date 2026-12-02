import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Check, Smartphone, WifiOff } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EntitlementError, type RestrictedAction } from '@/lib/entitlements';
import { LINKS } from '@/components/landing/primitives';

/* ---------------------------------------------------------------- requests */

export type GateRequest =
  | { kind: 'task'; action: 'create' | 'edit' | 'complete' | 'delete' | 'subtask' }
  | { kind: 'note-limit'; used: number; limit: number }
  | { kind: 'milestone-limit'; used: number; limit: number }
  | { kind: 'group' }
  | { kind: 'unverified' }
  | { kind: 'feature'; name: string; description: string };

const TASK_VERB: Record<string, string> = {
  create: 'Creating tasks',
  edit: 'Editing tasks',
  complete: 'Completing tasks',
  delete: 'Deleting tasks',
  subtask: 'Managing subtasks',
};

function requestFromAction(action: RestrictedAction): GateRequest | null {
  if (action === 'task.create') return { kind: 'task', action: 'create' };
  if (action === 'task.update') return { kind: 'task', action: 'edit' };
  if (action === 'task.complete') return { kind: 'task', action: 'complete' };
  if (action === 'task.delete') return { kind: 'task', action: 'delete' };
  if (action === 'task.subtask') return { kind: 'task', action: 'subtask' };
  return null;
}

/* ------------------------------------------------------------------ content */

interface GateContent {
  eyebrow: string;
  title: string;
  body: string;
  usage?: { used: number; limit: number; unit: string };
  showBenefits: boolean;
  mobileHint?: string;
  icon: 'pro' | 'offline';
}

function contentFor(req: GateRequest): GateContent {
  switch (req.kind) {
    case 'task':
      return {
        eyebrow: 'Pro feature',
        title: `${TASK_VERB[req.action]} on the web is part of Pro`,
        body: 'Your tasks stay fully visible here, including everything you create on your phone. Managing them from the web is included with Pro.',
        showBenefits: true,
        mobileHint: 'You can keep creating and editing tasks in the TaskMate Android app on the Free plan.',
        icon: 'pro',
      };
    case 'note-limit':
      return {
        eyebrow: 'Free plan limit',
        title: 'You have used both Free notes',
        body: `The Free plan includes ${req.limit} notes. Your existing notes stay available. You can edit or delete them, or upgrade to Pro for unlimited notes.`,
        usage: { used: req.used, limit: req.limit, unit: 'notes' },
        showBenefits: true,
        icon: 'pro',
      };
    case 'milestone-limit':
      return {
        eyebrow: 'Free plan limit',
        title: 'You have used your Free milestone',
        body: `The Free plan includes ${req.limit} milestone. Your existing milestone stays available. Upgrade to Pro for unlimited milestones.`,
        usage: { used: req.used, limit: req.limit, unit: 'milestone' },
        showBenefits: true,
        icon: 'pro',
      };
    case 'group':
      return {
        eyebrow: 'Pro feature',
        title: 'Managing groups on the web is part of Pro',
        body: 'You can see your groups, members and shared tasks here. Creating or joining groups and changing shared tasks from the web is included with Pro.',
        showBenefits: true,
        mobileHint: 'You can keep creating and joining groups in the TaskMate Android app on the Free plan.',
        icon: 'pro',
      };
    case 'unverified':
      return {
        eyebrow: 'Subscription not verified',
        title: "We couldn't confirm your plan",
        body: 'Your data is safe and still visible. Changes are paused until TaskMate can check your subscription. Check your connection and try again.',
        showBenefits: false,
        icon: 'offline',
      };
    case 'feature':
      return { eyebrow: 'Pro feature', title: `${req.name} is part of Pro`, body: req.description, showBenefits: true, icon: 'pro' };
  }
}

/** Matches the Free vs Pro comparison on the public pricing page. */
const BENEFITS = [
  'Create, edit, complete and delete tasks on the web',
  'Unlimited notes and milestones',
  'Unlimited AI Coach chats',
  'Premium themes, no ads in the Android app',
];

/* ---------------------------------------------------------------- component */

interface UpgradeGateProps {
  request: GateRequest | null;
  onClose: () => void;
}

export const UpgradeGate = ({ request, onClose }: UpgradeGateProps) => {
  const c = request ? contentFor(request) : null;
  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="gap-0 overflow-hidden border-slate-200 bg-white p-0 shadow-xl dark:border-white/10 dark:bg-[#14141c] max-sm:bottom-0 max-sm:top-auto max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-[440px]"
        data-testid="upgrade-gate"
      >
        {c && (
          <div className="p-6 sm:p-7">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#7a54b8]/10 text-[#7a54b8] dark:bg-[#b79cff]/10 dark:text-[#b79cff]">
                {c.icon === 'offline' ? <WifiOff className="h-4 w-4" aria-hidden="true" /> : <span className="text-[11px] font-bold tracking-wide">PRO</span>}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{c.eyebrow}</span>
            </div>

            <DialogTitle className="text-xl font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">{c.title}</DialogTitle>
            <DialogDescription className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{c.body}</DialogDescription>

            {c.usage && (
              <div className="mt-5" role="group" aria-label="Free plan usage">
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {c.usage.used} of {c.usage.limit} {c.usage.unit} used
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Free plan</span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={c.usage.limit}
                  aria-valuenow={Math.min(c.usage.used, c.usage.limit)}
                >
                  <div className="h-full rounded-full bg-[#7a54b8] dark:bg-[#b79cff]" style={{ width: `${Math.min(100, (c.usage.used / c.usage.limit) * 100)}%` }} />
                </div>
              </div>
            )}

            {c.showBenefits && (
              <ul className="mt-5 space-y-2 border-t border-slate-200 pt-5 dark:border-white/10">
                {BENEFITS.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2f9e97] dark:text-[#4ABFB8]" aria-hidden="true" />
                    {b}
                  </li>
                ))}
              </ul>
            )}

            {c.mobileHint && (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-600 dark:bg-white/[0.04] dark:text-slate-400">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {c.mobileHint}
              </p>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
              >
                {c.showBenefits ? 'Not now' : 'Close'}
              </button>
              {c.showBenefits && (
                <>
                  <a
                    href="/#pricing"
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/5"
                  >
                    Explore Pro
                  </a>
                  <a
                    href={LINKS.playStore}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center rounded-lg bg-[#7a54b8] px-4 text-sm font-semibold text-white hover:bg-[#6a47a6]"
                  >
                    Get Pro on Android
                  </a>
                </>
              )}
            </div>
            {c.showBenefits && (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Pro is purchased in the Android app through Google Play. This page updates as soon as your plan changes.</p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

/* ------------------------------------------------------------------ context */

interface GateContextValue {
  openGate: (req: GateRequest) => void;
  /** Returns true if `err` was an EntitlementError and a gate was opened. */
  handleError: (err: unknown) => boolean;
  /** Open the gate for a refused decision from `useEntitlement().can()`. */
  gateFor: (action: RestrictedAction, d: { reason?: string; used?: number; limit?: number }) => void;
}

const GateContext = createContext<GateContextValue | undefined>(undefined);

export const UpgradeGateProvider = ({ children }: { children: ReactNode }) => {
  const [request, setRequest] = useState<GateRequest | null>(null);

  const openGate = useCallback((r: GateRequest) => setRequest(r), []);

  const gateFor = useCallback<GateContextValue['gateFor']>((action, d) => {
    if (d.reason === 'unverified') return setRequest({ kind: 'unverified' });
    if (action === 'note.create') return setRequest({ kind: 'note-limit', used: d.used ?? 0, limit: d.limit ?? 2 });
    if (action === 'milestone.create') return setRequest({ kind: 'milestone-limit', used: d.used ?? 0, limit: d.limit ?? 1 });
    if (action === 'group.manage') return setRequest({ kind: 'group' });
    const r = requestFromAction(action);
    if (r) setRequest(r);
  }, []);

  const handleError = useCallback(
    (err: unknown) => {
      if (!(err instanceof EntitlementError)) return false;
      gateFor(err.decision.feature, err.decision);
      return true;
    },
    [gateFor],
  );

  const value = useMemo(() => ({ openGate, handleError, gateFor }), [openGate, handleError, gateFor]);
  return (
    <GateContext.Provider value={value}>
      {children}
      <UpgradeGate request={request} onClose={() => setRequest(null)} />
    </GateContext.Provider>
  );
};

export const useUpgradeGate = () => {
  const ctx = useContext(GateContext);
  if (!ctx) throw new Error('useUpgradeGate must be used within UpgradeGateProvider');
  return ctx;
};
