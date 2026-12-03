import { useEffect, useState } from 'react';
import { subscribeOnboarding, type OnboardingAnswers } from '@/data/onboardingRepo';

/** Live onboarding answers for a user (user_profiles/{uid}). `loaded` is false until the first read answers. */
export function useOnboardingAnswers(uid: string | null) {
  const [state, setState] = useState<{ answers: Partial<OnboardingAnswers>; loaded: boolean; error: Error | null }>({
    answers: {},
    loaded: false,
    error: null,
  });

  useEffect(() => {
    if (!uid) return;
    return subscribeOnboarding(
      uid,
      (answers) => setState({ answers, loaded: true, error: null }),
      (error) => setState({ answers: {}, loaded: true, error }),
    );
  }, [uid]);

  return state;
}
