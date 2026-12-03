import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useState, type FocusEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { useMedia } from '@/lib/use-media';
import { Route } from '@/routes';
import { GuideCopy } from './guide-copy';
import { guideStore, PAGE_ROUTE, useGuideState } from './guide-model';
import { StepFooter } from './guide-buttons';
import { GuideExtra } from './guide-extra';
import { GuideHeader } from './guide-header';
import { useOnboarding } from './onboarding-api';
import { WizardCopy as Copy } from './wizard-copy';
import { Page, resumePage } from './wizard-model';

// Owner, 02/12/2026: on a step's page the guide is a fixed footer (back left, continue right, the
// step in the middle); the small badge that grows on hover lives on Início only.
const BADGE =
  'sticky bottom-[4.5rem] z-30 mx-auto mb-3 w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-line-strong bg-card shadow-card md:bottom-4';
const NO_HOVER = '(hover: none)';
const NARROW = 448;
const WIDE = 640;
const SHUT = { height: 0, opacity: 0 };
const SHOWN = { height: 'auto', opacity: 1 };

export function GuideBar() {
  const onboarding = useOnboarding();
  const view = onboarding.data;
  const { page } = useGuideState(view ? resumePage(view) : null);
  const { pathname } = useLocation();
  const go = useGo();
  if (!view?.current || !page) return null;
  if (pathname === Route.home) return <HomeBadge page={page} go={go} />;
  if (!pathname.startsWith(PAGE_ROUTE[page])) return null;
  return (
    <>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4 empty:hidden md:px-8">
        <GuideExtra page={page} view={view} />
      </div>
      <StepFooter key={page} page={page} view={view} refetch={onboarding.refetch} go={go} />
    </>
  );
}

function useGo() {
  const navigate = useNavigate();
  return (page: Page | null) => {
    guideStore.setPage(page);
    void navigate(page ? PAGE_ROUTE[page] : Route.onboarding);
  };
}

/** Pointer over it, focus inside it, or opened with the chevron (touch starts open). */
function useExpanded() {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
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

interface BadgeProps {
  page: Page;
  go: (page: Page) => void;
}

/** Início: step, title and progress; on hover the step's text, why it matters and the way in. */
function HomeBadge({ page, go }: Readonly<BadgeProps>) {
  const { expanded, pinned, setPinned, handlers } = useExpanded();
  return (
    <m.aside
      aria-label={GuideCopy.label}
      className={BADGE}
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
            <BadgeBody page={page} go={go} />
          </m.div>
        )}
      </AnimatePresence>
    </m.aside>
  );
}

function BadgeBody({ page, go }: Readonly<BadgeProps>) {
  const info = Copy.pages[page];
  return (
    <div className="grid gap-3 border-t px-4 pt-3 pb-4 md:px-5">
      <p className="text-sm">{info.text}</p>
      <p className="text-sm text-muted-foreground">{info.why}</p>
      <Button
        className="justify-self-end"
        onClick={() => {
          go(page);
        }}
      >
        {GuideCopy.open}
      </Button>
    </div>
  );
}
