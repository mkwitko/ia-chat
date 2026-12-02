import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { nextPage, previousPage } from './guide-model';
import { missingOf, useAdvance } from './wizard-advance';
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

interface ActionsProps {
  page: Page;
  view: OnboardingView;
  refetch: () => Promise<{ data?: OnboardingView | undefined }>;
  /** What is missing stays on screen after the pointer leaves. */
  onBlocked: () => void;
  go: (page: Page | null) => void;
}

/** "Continuar" reads the server again first: what was saved on the real screen counts. */
export function GuideActions({ page, view, refetch, go, onBlocked }: Readonly<ActionsProps>) {
  const [missing, setMissing] = useState<string | null>(null);
  const advance = useAdvance({
    page,
    view,
    onNext: () => {
      go(nextPage(page));
    },
  });
  const proceed = async () => {
    const fresh = (await refetch()).data ?? view;
    const gap = missingOf(page, fresh, '');
    setMissing(gap);
    if (gap) onBlocked();
    if (!gap) await advance.next('');
  };
  return (
    <div className="grid gap-2">
      {missing && (
        <p role="alert" className="text-sm font-medium text-attention">
          {missing}
        </p>
      )}
      <GuideButtons
        page={page}
        view={view}
        pending={advance.pending}
        onNext={() => void proceed()}
        onSkip={advance.skip}
        onBack={go}
      />
    </div>
  );
}
