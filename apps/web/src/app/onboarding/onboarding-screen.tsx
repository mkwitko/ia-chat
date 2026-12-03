import { useEffect } from 'react';
import { Navigate } from 'react-router';
import { CardSkeleton } from '@/components/ui/skeleton';
import { LoadError } from '../inbox/query-states';
import { guideStore, PAGE_ROUTE, useGuideState } from './guide-model';
import { useOnboarding } from './onboarding-api';
import { WizardCopy as Copy } from './wizard-copy';
import { Done } from './wizard-done';
import { resumePage } from './wizard-model';

const FRAME = 'mx-auto grid w-full max-w-3xl gap-6 px-4 pt-5 pb-16 md:px-8 md:pt-10';

/**
 * /configuracao (links in e-mails, Início, Mais): no screen of its own any more (owner,
 * 02/12/2026). It opens the real page of the current step, where the guide bar takes over; once
 * every step is settled it shows the "Pronto" summary.
 */
export function OnboardingScreen() {
  const onboarding = useOnboarding();
  const view = onboarding.data;
  const { page } = useGuideState(view ? resumePage(view) : null);
  const open = Boolean(view?.current && page);
  useEffect(() => {
    if (open) guideStore.setHidden(false);
  }, [open]);
  if (view && open && page) return <Navigate to={PAGE_ROUTE[page]} replace />;
  return (
    <section className={FRAME}>
      {onboarding.isPending && <CardSkeleton />}
      {onboarding.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void onboarding.refetch()} />
      )}
      {view && !open && <Done />}
    </section>
  );
}
