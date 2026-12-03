import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import BootSplash from '@/components/auth/BootSplash';
import { peekSignedOut } from '@/lib/sessionHint';
import { routeForStep } from '@/lib/onboarding';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Onboarding screens: for accounts still in onboarding only. Finished accounts go to the app. */
  onboarding?: boolean;
}

const ProtectedRoute = ({ children, onboarding = false }: ProtectedRouteProps) => {
  const { user, loading, profileReady } = useAuth();
  const location = useLocation();

  if (loading || (user && !profileReady)) {
    return <BootSplash />;
  }

  if (!user) {
    // A deliberate sign-out lands quietly on sign-in. Anything else remembers where the visitor was going.
    if (peekSignedOut()) return <Navigate to="/auth" replace />;
    return <Navigate to="/auth" replace state={{ from: location.pathname + location.search, reason: 'protected' }} />;
  }

  const unfinished = user.onboardingDone === false;

  if (onboarding) {
    return unfinished ? <>{children}</> : <Navigate to="/dashboard" replace />;
  }

  // Accounts still in onboarding resume at their saved step before they reach the app.
  if (unfinished) {
    return <Navigate to={routeForStep(user.onboardingStep)} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
