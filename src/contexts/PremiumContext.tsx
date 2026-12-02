import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useEntitlement } from './EntitlementContext';

interface PremiumContextType {
  /** True only when users/{uid}.isPro === true was read from Firestore. */
  isPremium: boolean;
  isLoading: boolean;
  /** Pro status is live (Firestore listener), so there is nothing to refresh. Kept for API compatibility. */
  refreshPremiumStatus: () => Promise<void>;
  plans: { id: string; name: string; tag?: string }[];
}

const PremiumContext = createContext<PremiumContextType | undefined>(undefined);

export const usePremium = () => {
  const context = useContext(PremiumContext);
  if (!context) throw new Error('usePremium must be used within a PremiumProvider');
  return context;
};

const plans = [
  { id: 'free', name: 'Free', tag: 'forever' },
  { id: 'monthly', name: 'Premium Monthly', tag: 'Best for trying' },
  { id: 'yearly', name: 'Premium Yearly', tag: 'Save more with annual' },
  { id: 'lifetime', name: 'Premium Lifetime', tag: 'One-time payment' },
];

export const PremiumProvider = ({ children }: { children: ReactNode }) => {
  const { entitlement, loading } = useEntitlement();
  const value = useMemo<PremiumContextType>(
    () => ({
      isPremium: entitlement.isPro,
      isLoading: loading,
      refreshPremiumStatus: async () => undefined,
      plans,
    }),
    [entitlement.isPro, loading],
  );
  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>;
};
