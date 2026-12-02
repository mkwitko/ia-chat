import { Button } from '@/components/ui/button';
import { previousPage } from './guide-model';
import type { OnboardingView } from './onboarding-api';
import { WizardCopy as Copy } from './wizard-copy';
import { Page, SKIPPABLE } from './wizard-model';

interface ButtonsProps {
  page: Page;
  view: OnboardingView;
  pending: boolean;
  onNext: () => void;
  onSkip: () => void;
  onBack: (page: Page) => void;
}

/** One filled button; "Voltar" and "Pular por agora" stay quiet. */
export function GuideButtons({
  page,
  view,
  pending,
  onNext,
  onSkip,
  onBack,
}: Readonly<ButtonsProps>) {
  const back = page === Page.liveTest ? null : previousPage(page);
  const skippable = SKIPPABLE.has(page) && !(page === Page.whatsapp && view.whatsappConnected);
  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-row-reverse">
      <Button size="lg" className="sm:min-w-44" disabled={pending} onClick={onNext}>
        {primaryLabel(page)}
      </Button>
      {skippable && (
        <Button size="lg" variant="ghost" disabled={pending} onClick={onSkip}>
          {Copy.skip}
        </Button>
      )}
      {back && (
        <Button
          size="lg"
          variant="ghost"
          className="sm:mr-auto"
          onClick={() => {
            onBack(back);
          }}
        >
          {Copy.back}
        </Button>
      )}
    </div>
  );
}

function primaryLabel(page: Page): string {
  if (page === Page.activation) return Copy.activate;
  if (page === Page.liveTest) return Copy.seeSummary;
  return Copy.next;
}
