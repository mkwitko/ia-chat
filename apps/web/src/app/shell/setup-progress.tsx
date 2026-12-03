import { useOnboarding } from '../onboarding/onboarding-api';
import { STEP_INFO } from '../onboarding/onboarding-copy';
import { progressOf, type SetupProgress } from './setup-model';

/** Unfinished setup, or null once every step is settled (and while it loads). */
export function useSetupProgress(): SetupProgress | null {
  const data = useOnboarding().data;
  return data ? progressOf(data, (step) => STEP_INFO[step].title) : null;
}
