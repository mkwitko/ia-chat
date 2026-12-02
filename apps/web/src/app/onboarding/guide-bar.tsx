import { ChevronUp, Compass } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { ProgressBar } from '../screens/progress-bar';
import { GuideCopy } from './guide-copy';
import { guideStore, nextPage, PAGE_ROUTE, useGuideState } from './guide-model';
import { GuideButtons } from './guide-buttons';
import { GuideExtra } from './guide-extra';
import { useOnboarding, type OnboardingView } from './onboarding-api';
import { useAdvance, missingOf } from './wizard-advance';
import { WizardCopy as Copy } from './wizard-copy';
import { Page, PAGES, resumePage } from './wizard-model';

const BAR =
  'sticky bottom-[4.5rem] z-30 mx-auto mb-3 w-[calc(100%-2rem)] max-w-3xl rounded-2xl border border-line-strong bg-card shadow-card md:bottom-4';

/** Owner, 02/12/2026: the setup guides over the real screens, from a bar at the bottom. */
export function GuideBar() {
  const onboarding = useOnboarding();
  const view = onboarding.data;
  const { page, hidden } = useGuideState(view ? resumePage(view) : null);
  if (!view?.current || !page) return null;
  if (hidden) return <FoldedGuide page={page} />;
  return <OpenGuide key={page} page={page} view={view} refetch={onboarding.refetch} />;
}

function useGo() {
  const navigate = useNavigate();
  return (page: Page | null) => {
    guideStore.setPage(page);
    void navigate(page ? PAGE_ROUTE[page] : Route.onboarding);
  };
}

function FoldedGuide({ page }: Readonly<{ page: Page }>) {
  const go = useGo();
  return (
    <div className="sticky bottom-[4.5rem] z-30 mb-3 flex justify-center md:bottom-4">
      <Button
        className="shadow-card"
        onClick={() => {
          guideStore.setHidden(false);
          go(page);
        }}
      >
        <Compass aria-hidden="true" />
        {GuideCopy.resume(PAGES.indexOf(page) + 1, PAGES.length)}
      </Button>
    </div>
  );
}

interface OpenProps {
  page: Page;
  view: OnboardingView;
  refetch: () => Promise<{ data?: OnboardingView | undefined }>;
}

function OpenGuide({ page, view, refetch }: Readonly<OpenProps>) {
  const go = useGo();
  const { pathname } = useLocation();
  const away = !pathname.startsWith(PAGE_ROUTE[page]);
  return (
    <aside aria-label={GuideCopy.label} className={BAR}>
      <div className="grid gap-3 p-4 md:p-5">
        <GuideHeader page={page} />
        <GuideText page={page} />
        {away ? (
          <Button
            className="justify-self-start"
            onClick={() => {
              go(page);
            }}
          >
            {GuideCopy.backToStep}
          </Button>
        ) : (
          <>
            <GuideExtra page={page} view={view} />
            <GuideActions page={page} view={view} refetch={refetch} go={go} />
          </>
        )}
      </div>
    </aside>
  );
}

function GuideHeader({ page }: Readonly<{ page: Page }>) {
  const position = PAGES.indexOf(page) + 1;
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm font-medium whitespace-nowrap text-muted-foreground">
        {Copy.progress(position, PAGES.length)}
      </span>
      <div className="flex-1">
        <ProgressBar value={position} total={PAGES.length} label={Copy.pages[page].title} />
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          guideStore.setHidden(true);
        }}
      >
        {Copy.leave}
      </Button>
    </div>
  );
}

function GuideText({ page }: Readonly<{ page: Page }>) {
  const [why, setWhy] = useState(false);
  const info = Copy.pages[page];
  return (
    <div className="grid gap-1">
      <p className="text-lg font-semibold">{info.title}</p>
      <p className="text-sm">{info.text}</p>
      <button
        type="button"
        aria-expanded={why}
        className="inline-flex items-center gap-1 justify-self-start text-sm font-medium text-jade-ink"
        onClick={() => {
          setWhy(!why);
        }}
      >
        {GuideCopy.why}
        <ChevronUp className={why ? 'size-4' : 'size-4 rotate-180'} aria-hidden="true" />
      </button>
      {why && <p className="text-sm text-muted-foreground">{info.why}</p>}
    </div>
  );
}

interface ActionsProps extends OpenProps {
  go: (page: Page | null) => void;
}

/** "Continuar" reads the server again first: what was saved on the real screen counts. */
function GuideActions({ page, view, refetch, go }: Readonly<ActionsProps>) {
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
