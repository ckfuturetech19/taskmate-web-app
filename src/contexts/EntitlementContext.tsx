import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from './AuthContext';
import {
  decide,
  deriveEntitlement,
  UNVERIFIED,
  type Decision,
  type Entitlement,
  type RestrictedAction,
  type Usage,
} from '@/lib/entitlements';

interface EntitlementContextValue {
  entitlement: Entitlement;
  /** True until the first server/cache answer for users/{uid} arrives. */
  loading: boolean;
  /** UI-level check. The data layer re-checks against the server on every write. */
  can: (action: RestrictedAction, usage?: Usage) => Decision;
}

const EntitlementContext = createContext<EntitlementContextValue | undefined>(undefined);

/**
 * One live listener on users/{uid}. When the RevenueCat webhook flips isPro (purchase,
 * renewal, expiry) the whole UI updates without a reload.
 */
export const EntitlementProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [entitlement, setEntitlement] = useState<Entitlement>(UNVERIFIED);
  const [loading, setLoading] = useState<boolean>(!!uid);

  useEffect(() => {
    if (!uid) {
      setEntitlement(UNVERIFIED);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        setEntitlement(snap.exists() ? deriveEntitlement(snap.data()) : UNVERIFIED);
        setLoading(false);
      },
      () => {
        // Permission or network error: never guess. Reads stay allowed, writes are refused.
        setEntitlement(UNVERIFIED);
        setLoading(false);
      },
    );
    return unsub;
  }, [uid]);

  const can = useCallback((action: RestrictedAction, usage?: Usage) => decide(action, entitlement, usage), [entitlement]);
  const value = useMemo(() => ({ entitlement, loading, can }), [entitlement, loading, can]);
  return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>;
};

export const useEntitlement = () => {
  const ctx = useContext(EntitlementContext);
  if (!ctx) throw new Error('useEntitlement must be used within an EntitlementProvider');
  return ctx;
};
