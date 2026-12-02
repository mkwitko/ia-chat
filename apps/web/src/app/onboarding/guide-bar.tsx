import { ChevronUp, Compass } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useState, type FocusEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { useMedia } from '@/lib/use-media';
import { GuideCopy } from './guide-copy';
import { guideStore, PAGE_ROUTE, useGuideState } from './guide-model';
import { GuideActions } from './guide-buttons';
import { GuideHeader, LeaveButton } from './guide-header';
import { GuideExtra } from './guide-extra';
import { useOnboarding, type OnboardingView } from './onboarding-api';
import { WizardCopy as Copy } from './wizard-copy';
import { Page, PAGES, resumePage } from './wizard-model';

// Owner, 02/12/2026: small by default, the whole guide on hover (or focus, or a tap on touch),
// with Motion springs so it grows and settles instead of snapping.
const BAR =
  'sticky bottom-[4.5rem] z-30 mx-auto mb-3 w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-line-strong bg-card shadow-card md:bottom-4';
const NO_HOVER = '(hover: none)';
const NARROW = 448;
const WIDE = 768;
const SHUT = { height: 0, opacity: 0 };
const SHOWN = { height: 'auto', opacity: 1 };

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

/** Pointer over it, focus inside it, or opened with the chevron (touch). */
function useExpanded() {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  // Touch screens have no hover: there the guide starts open (Continuar always in reach).
  const [pinned, setPinned] = useState(useMedia(NO_HOVER));
  const handlers = {
    onHoverStart: () => {
      setHover(true);
    },
    onHoverEnd: () => {
      setHover(false);
    },
    onFocus: () => {
      setFocus(true);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false);
    },
  };
  return { expanded: hover || focus || pinned, pinned, setPinned, handlers };
}

function OpenGuide({ page, view, refetch }: Readonly<OpenProps>) {
  const { expanded, pinned, setPinned, handlers } = useExpanded();
  return (
    <m.aside
      aria-label={GuideCopy.label}
      className={BAR}
      initial={false}
      animate={{ maxWidth: expanded ? WIDE : NARROW }}
      {...handlers}
    >
      <GuideHeader
        page={page}
        open={expanded}
        onToggle={() => {
          setPinned(!pinned);
        }}
      />
      <AnimatePresence initial={false}>
        {expanded && (
          <m.div key="body" initial={SHUT} animate={SHOWN} exit={SHUT}>
            <GuideBody
              page={page}
              view={view}
              refetch={refetch}
              onBlocked={() => {
                setPinned(true);
              }}
            />
          </m.div>
        )}
      </AnimatePresence>
    </m.aside>
  );
}

function GuideBody({
  page,
  view,
  refetch,
  onBlocked,
}: Readonly<OpenProps & { onBlocked: () => void }>) {
  const go = useGo();
  const { pathname } = useLocation();
  const away = !pathname.startsWith(PAGE_ROUTE[page]);
  return (
    <div className="grid gap-3 border-t px-4 pt-3 pb-4 md:px-5">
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
          <GuideActions page={page} view={view} refetch={refetch} go={go} onBlocked={onBlocked} />
        </>
      )}
      <LeaveButton />
    </div>
  );
}

function GuideText({ page }: Readonly<{ page: Page }>) {
  const [why, setWhy] = useState(false);
  const info = Copy.pages[page];
  return (
    <div className="grid gap-1">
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
