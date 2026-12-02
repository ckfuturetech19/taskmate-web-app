import { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { usePremium } from '@/contexts/PremiumContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from './UpgradeGate';
import { btnPrimary } from '@/components/app/kit';

interface PremiumGateProps {
  children: ReactNode;
  feature: string;
  description?: string;
  fallback?: ReactNode;
  showUpgradePrompt?: boolean;
  variant?: 'dialog' | 'inline' | 'banner';
}

/**
 * Wraps a whole Pro-only feature. Children render only when users/{uid}.isPro === true
 * was read from Firestore; otherwise a contextual panel opens the shared upgrade gate.
 * (Anything inside that writes data is ALSO checked by the data layer.)
 */
const PremiumGate = ({ children, feature, description, fallback, showUpgradePrompt = true }: PremiumGateProps) => {
  const { isPremium, isLoading } = usePremium();
  const { entitlement } = useEntitlement();
  const { openGate } = useUpgradeGate();

  if (isLoading) return <div className="mx-auto h-40 max-w-md animate-pulse rounded-xl bg-slate-200/60 dark:bg-white/5" role="status" aria-label="Checking your plan" />;
  if (isPremium) return <>{children}</>;
  if (fallback) return <>{fallback}</>;
  if (!showUpgradePrompt) return null;

  const unverified = entitlement.isUnverified;
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#7a54b8]/10 text-[#7a54b8] dark:bg-[#b79cff]/10 dark:text-[#b79cff]"><Lock className="h-5 w-5" aria-hidden="true" /></span>
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{unverified ? "We couldn't confirm your plan" : `${feature} is part of Pro`}</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        {unverified ? 'Check your connection and reload. Your data is safe.' : description || 'Upgrade to TaskMate Pro to use this on the web.'}
      </p>
      {!unverified && (
        <button
          type="button"
          className={`${btnPrimary} mt-6`}
          onClick={() => openGate({ kind: 'feature', name: feature, description: description || 'This feature is included with TaskMate Pro.' })}
        >
          See what is in Pro
        </button>
      )}
    </div>
  );
};

export default PremiumGate;
