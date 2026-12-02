import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CardSkeleton, StatSkeleton } from '@/components/ui/skeleton';
import { LoadError } from '../inbox/query-states';
import { EmptyState } from '../screens/empty-state';
import { HelpArticle } from '../screens/screen-help';
import { Screen } from '../screens/screen';
import { ServiceStatus } from '../shell/service-status';
import { SimulatorLink } from '../simulator/simulator-link';
import { AttentionSection, hasAttention, useOthers } from './attention-section';
import { ResultsLink, TodaySection } from './day-sections';
import { DayStats, useGreeting } from './day-stats';
import { FirstBookingMoment } from './first-booking';
import { HomeDashboard } from './home-dashboard';
import { TipLine } from './tip-line';
import { useHome, type HomeView } from './home-api';
import { HomeCopy as Copy } from './home-copy';
import { NextActionCard } from './next-action-card';
import { NextKind, nextActionOf, type NextAction } from './next-action';
import { StatusCard, useTopStatus } from './status-card';
import { isUrgent, StatusKind, type TopStatus } from './status-model';
import { ToMarkSection } from './to-mark-section';

const STAT_TILES = 3;
/** The tiles' real heights (the day ring makes the first two taller), so nothing jumps on load. */
const TILE_HEIGHTS = 'min-h-[174px] last:odd:min-h-[124px] md:min-h-40 md:last:odd:min-h-40';

const isEmptyAccount = (home: HomeView) =>
  home.month.contacts === 0 && home.today.length === 0 && !hasAttention(home);

/**
 * Spec 10, "Início" (owner, 30/11/2026): one "next thing to do" on top, urgency and safety first;
 * the rest is folded or secondary. The service status sits at the bottom, outside any card.
 */
export function HomeScreen() {
  const home = useHome();
  const status = useTopStatus();
  const next = home.data ? nextActionOf({ home: home.data, status }) : null;
  const greeting = useGreeting(home.data?.timezone);
  return (
    <Screen
      title={greeting.title}
      subtitle={greeting.today}
      help={HelpArticle.home}
      hint={Copy.hint}
    >
      {/* While the home loads, only a problem that stops the service is worth showing. */}
      {!home.data && isUrgent(status) && <StatusCard status={status} />}
      {home.isPending && (
        <>
          <CardSkeleton />
          <StatSkeleton cells={STAT_TILES} cellClassName={TILE_HEIGHTS} />
        </>
      )}
      {home.isError && (
        <LoadError
          message={Copy.loadFailed}
          hint={Copy.loadFailedHint}
          onRetry={() => void home.refetch()}
        />
      )}
      {home.data && next && <Loaded home={home.data} next={next} status={status} />}
    </Screen>
  );
}

function Loaded({
  home,
  next,
  status,
}: Readonly<{ home: HomeView; next: NextAction; status: TopStatus }>) {
  // The status the top card did not take (a tip, or a problem behind a waiting patient) waits below.
  const below = next.kind === NextKind.status || status.kind === StatusKind.ok ? null : status;
  const others = useOthers(home, next.kind === NextKind.conversation ? next.item.id : undefined);
  if (isEmptyAccount(home))
    return (
      <>
        {next.kind === NextKind.status && (
          <NextActionCard next={next} timezone={home.timezone} others={0} />
        )}
        <HomeDashboard timezone={home.timezone} />
        {/* Side by side on a wide screen, so the first visit is not a column on the left. */}
        <div className="grid xl:grid-cols-2 xl:gap-12">
          <EmptyState {...Copy.empty} action={<SimulatorLink />} />
          <div>
            <Secondary status={below} />
          </div>
        </div>
      </>
    );
  return (
    <>
      {/* Nothing next: the "Para você" tile already says so; a second strip only repeated it. */}
      {next.kind !== NextKind.none && (
        <NextActionCard next={next} timezone={home.timezone} others={others.total} />
      )}
      <DayStats home={home} />
      <HomeDashboard timezone={home.timezone} />
      <Content home={home} next={next} below={below} />
    </>
  );
}

function Content({
  home,
  next,
  below,
}: Readonly<{ home: HomeView; next: NextAction; below: TopStatus | null }>) {
  const skipConversation = next.kind === NextKind.conversation ? next.item.id : undefined;
  const skipMark = next.kind === NextKind.toMark ? next.item.id : undefined;
  return (
    // minmax(0,…) on every breakpoint: an auto track grows to the truncated rows' min-content.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      {/* Nothing waiting: the left column empties and "Hoje" takes the wide track (peer-empty). */}
      <div className="peer min-w-0 empty:hidden">
        <AttentionSection home={home} skipId={skipConversation} />
        <FirstBookingMoment home={home} />
        <ToMarkSection home={home} skipId={skipMark} />
        {/* The wide column: a step title in the narrow one wrapped to three lines. */}
        <BelowStatus status={isTip(below) ? null : below} />
      </div>
      <div className="min-w-0 xl:peer-empty:contents">
        <TodaySection home={home} />
        <SidePanel tip={isTip(below) ? below : null} />
      </div>
    </div>
  );
}

function BelowStatus({ status }: Readonly<{ status: TopStatus | null }>): ReactNode {
  if (!status) return null;
  return (
    <div className="pt-8">
      <StatusCard status={status} />
    </div>
  );
}

/**
 * The service and the way to the month, held in one card so they do not float on the ground.
 * Round 6: the phone's story ends at "Hoje" (the status lives in Mais, the month in the tile).
 */
function SidePanel({ tip }: Readonly<{ tip: Tip | null }>) {
  return (
    <div className="pt-6 max-md:hidden">
      <div className="rounded-2xl bg-card p-5 shadow-card">
        <ServiceSection tip={tip} className="p-0" />
        <ResultsLink />
      </div>
    </div>
  );
}

type Tip = Extract<TopStatus, { kind: typeof StatusKind.tip }>;
const isTip = (status: TopStatus | null): status is Tip => status?.kind === StatusKind.tip;

/** The service in words and, when there is one, the suggestion folded in as its last line. */
function ServiceSection({
  tip = null,
  className,
}: Readonly<{ tip?: Tip | null; className?: string }>) {
  return (
    <section aria-label={Copy.serviceHeading} className={cn('px-4 pt-6 md:px-0', className)}>
      <h2 className="pb-2 text-lg">{Copy.serviceHeading}</h2>
      <ServiceStatus inline className="[&_li]:text-sm" />
      {tip && <TipLine tip={tip} />}
    </section>
  );
}

/** What is left of the status (a tip or a pending step) and the service in words, outside a card. */
function Secondary({ status }: Readonly<{ status: TopStatus | null }>): ReactNode {
  return (
    <>
      <BelowStatus status={isTip(status) ? null : status} />
      <ServiceSection tip={isTip(status) ? status : null} />
    </>
  );
}
