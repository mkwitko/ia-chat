import { useState } from 'react';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { nextPage, previousPage } from './guide-model';
import type { OnboardingView } from './onboarding-api';
import { missingOf, useAdvance } from './wizard-advance';
import { WizardCopy as Copy } from './wizard-copy';
import { Page, PAGES, SKIPPABLE } from './wizard-model';

// Three buttons on a 390 px phone: tighter padding there.
const TIGHT = 'max-sm:px-3.5';

interface FooterProps {
  page: Page;
  view: OnboardingView;
  refetch: () => Promise<{ data?: OnboardingView | undefined }>;
  go: (page: Page | null) => void;
}

/**
 * The step's fixed footer (owner, 02/12/2026): "Voltar" on the left, "Pular" and "Continuar" on
 * the right, the step in the middle (or what is still missing). "Continuar" reads the server again
 * first, so what was saved on the real page counts.
 */
/** Advances after re-reading the server; keeps what is still missing for the footer to say. */
function useStepAdvance({ page, view, refetch, go }: FooterProps) {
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
    if (!gap) await advance.next('');
  };
  return { missing, proceed, advance };
}

export function StepFooter(props: Readonly<FooterProps>) {
  const { page, view, go } = props;
  const { missing, proceed, advance } = useStepAdvance(props);
  const back = page === Page.liveTest ? null : previousPage(page);
  return (
    <ActionBar
      sticky
      start={
        back && (
          <BackButton
            onClick={() => {
              go(back);
            }}
          />
        )
      }
      center={<StepText page={page} missing={missing} />}
      end={
        <EndButtons
          page={page}
          view={view}
          pending={advance.pending}
          onSkip={advance.skip}
          onNext={() => void proceed()}
        />
      }
    />
  );
}

function BackButton({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <Button size="lg" variant="ghost" className={TIGHT} onClick={onClick}>
      {Copy.back}
    </Button>
  );
}

interface EndProps {
  page: Page;
  view: OnboardingView;
  pending: boolean;
  onSkip: () => void;
  onNext: () => void;
}

/** "Pular por agora" (quiet, when the step may wait) and the one filled button. */
function EndButtons({ page, view, pending, onSkip, onNext }: Readonly<EndProps>) {
  const skippable = SKIPPABLE.has(page) && !(page === Page.whatsapp && view.whatsappConnected);
  return (
    <>
      {skippable && (
        <Button size="lg" variant="ghost" className={TIGHT} disabled={pending} onClick={onSkip}>
          {Copy.skip}
        </Button>
      )}
      <Button size="lg" className={`${TIGHT} sm:min-w-40`} disabled={pending} onClick={onNext}>
        {primaryLabel(page)}
      </Button>
    </>
  );
}

function StepText({ page, missing }: Readonly<{ page: Page; missing: string | null }>) {
  if (missing)
    return (
      <p role="alert" className="font-medium text-attention">
        {missing}
      </p>
    );
  return (
    <p className="truncate">
      <span className="text-muted-foreground tabular-nums">
        {Copy.progress(PAGES.indexOf(page) + 1, PAGES.length)} ·{' '}
      </span>
      <span className="font-semibold">{Copy.pages[page].title}</span>
    </p>
  );
}

function primaryLabel(page: Page): string {
  if (page === Page.activation) return Copy.activate;
  if (page === Page.liveTest) return Copy.seeSummary;
  return Copy.next;
}
