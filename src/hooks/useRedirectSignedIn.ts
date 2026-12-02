import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { hasSessionHint, setSessionHint } from '@/lib/sessionHint';
import { whenIdle } from '@/lib/idle';

/**
 * Public pages: send a returning signed-in user to the dashboard, without loading Firebase for
 * anonymous visitors. Firebase is only imported when the session hint says someone was signed in.
 */
export function useRedirectSignedIn() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!hasSessionHint()) return;
    let cancelled = false;
    whenIdle(async () => {
      try {
        const { auth } = await import('@/lib/firebase');
        await auth.authStateReady();
        if (cancelled) return;
        if (auth.currentUser) navigate('/dashboard', { replace: true });
        else setSessionHint(false);
      } catch {
        /* ignore: the visitor simply stays on the public page */
      }
    }, 1500);
    return () => {
      cancelled = true;
    };
  }, [navigate]);
}
