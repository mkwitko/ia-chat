import { CardSkeleton } from '@/components/ui/skeleton';
import { useBilling } from '../billing/billing-api';
import { ConfigChatInvite } from '../config-chat/config-chat-invite';
import { LoadError } from '../inbox/query-states';
import { useOnboarding } from '../onboarding/onboarding-api';
import { EmptyState } from '../screens/empty-state';
import { EmptyArt } from '../screens/empty-art';
import { HelpArticle } from '../screens/screen-help';
import { Screen } from '../screens/screen';
import { useServices } from '../setup/setup-api';
import { SetupCheckCard } from '../setup-check/setup-check-card';
import { SETUP_PATH_CODES } from '../setup-check/setup-check-api';
import { ServiceStatus } from '../shell/service-status';
import { SimulatorLink } from '../simulator/simulator-link';
import { AttentionSection, hasAttention, useOthers } from './attention-section';
import { CallSection } from './call-section';
import { ResultsLink, TodaySection } from './day-sections';
import { DigestCard } from './digest-card';
import { FirstBookingMoment } from './first-booking';
import { HomeDashboard } from './home-dashboard';
import { useHome, type HomeView } from './home-api';
import { HomeCopy as Copy } from './home-copy';
import { HomeMode, homeModeOf, planChosenOf, setupPathOf } from './home-mode';
import { NextActionCard } from './next-action-card';
import { NextKind, nextActionOf, type NextAction } from './next-action';
import { SetupCard } from './setup-card';
import { StatusCard, useTopStatus } from './status-card';
import { isUrgent, StatusKind, type TopStatus } from './status-model';
import { TipLine } from './tip-line';
import { useGreeting } from './use-greeting';
import { ToMarkSection } from './to-mark-section';

const hasData = (home: HomeView) =>
  home.month.contacts > 0 || home.today.length > 0 || hasAttention(home);

/**
 * Spec 10, "Início". Round 7 (owner, 03/12/2026: "está bem esquisito, ainda mais sem dados"): one
 * column, full width; before the assistant is on, a setup path instead of a dashboard of zeros;
 * then the next thing to do, what waits, today, and the week and month only when they have data.
 */
export function HomeScreen() {
  const home = useHome();
  const onboarding = useOnboarding();
  const status = useTopStatus();
  const greeting = useGreeting(home.data?.timezone);
  const ready = home.data && onboarding.data;
  return (
    <Screen
      title={greeting.title}
      subtitle={greeting.today}
      help={HelpArticle.home}
      hint={Copy.hint}
    >
      {/* While the home loads, only a problem that stops the service is worth showing. */}
      {!ready && isUrgent(status) && <StatusCard status={status} />}
      {!ready && !home.isError && <CardSkeleton />}
      {home.isError && (
        <LoadError
          message={Copy.loadFailed}
          hint={Copy.loadFailedHint}
          onRetry={() => void home.refetch()}
        />
      )}
      {home.data && onboarding.data && (
        <Loaded home={home.data} status={status} assistantOn={onboarding.data.current === null} />
      )}
    </Screen>
  );
}

function Loaded({
  home,
  status,
  assistantOn,
}: Readonly<{ home: HomeView; status: TopStatus; assistantOn: boolean }>) {
  switch (homeModeOf({ assistantOn, hasData: hasData(home) })) {
    case HomeMode.setup:
      return <Setup status={status} />;
    case HomeMode.waiting:
      return <Waiting status={status} />;
    case HomeMode.day:
      return <Day home={home} next={nextActionOf({ home, status })} status={status} />;
    default:
      return null;
  }
}

/** Before the assistant is on: a problem first (it stops the service), then the path to start. */
function Setup({ status }: Readonly<{ status: TopStatus }>) {
  const onboarding = useOnboarding().data;
  const services = useServices().data?.services.length ?? 0;
  const planChosen = planChosenOf(useBilling().data);
  const path = setupPathOf({
    whatsappConnected: onboarding?.whatsappConnected ?? false,
    services,
    hoursSet: onboarding?.hoursSet ?? false,
    planChosen,
  });
  return (
    <>
      {status.kind === StatusKind.problem && <StatusCard status={status} />}
      <ConfigChatInvite className="mb-6" />
      <SetupCard path={path} />
      <SetupCheckCard skip={SETUP_PATH_CODES} className="mt-6" />
    </>
  );
}

/** On, and nobody has written yet: a welcome with the simulator, and the service in words. */
function Waiting({ status }: Readonly<{ status: TopStatus }>) {
  return (
    <>
      {isUrgent(status) && <StatusCard status={status} />}
      <ConfigChatInvite className="mb-6" />
      <EmptyState {...Copy.empty} art={EmptyArt.home} action={<SimulatorLink />} />
      <SetupCheckCard className="mt-6" />
      <div className="pt-6">
        <ServiceCard tip={isTip(status) ? status : null} results={false} />
      </div>
    </>
  );
}

function Day({
  home,
  next,
  status,
}: Readonly<{ home: HomeView; next: NextAction; status: TopStatus }>) {
  // The status the top card did not take (a tip, or a problem behind a waiting patient) waits below.
  const below = next.kind === NextKind.status || status.kind === StatusKind.ok ? null : status;
  const skipConversation = next.kind === NextKind.conversation ? next.item.id : undefined;
  const others = useOthers(home, skipConversation);
  return (
    <>
      <NextActionCard next={next} timezone={home.timezone} others={others.total} />
      <ConfigChatInvite className="mt-4" />
      <AttentionSection home={home} skipId={skipConversation} />
      <FirstBookingMoment home={home} />
      <ToMarkSection
        home={home}
        skipId={next.kind === NextKind.toMark ? next.item.id : undefined}
      />
      <CallSection home={home} />
      {below && !isTip(below) && (
        <div className="pt-8">
          <StatusCard status={below} />
        </div>
      )}
      <TodaySection home={home} />
      <DigestCard />
      <HomeDashboard timezone={home.timezone} />
      <SetupCheckCard className="mt-8" />
      <div className="pt-8">
        <ServiceCard tip={isTip(below) ? below : null} results />
      </div>
    </>
  );
}

type Tip = Extract<TopStatus, { kind: typeof StatusKind.tip }>;
const isTip = (status: TopStatus | null): status is Tip => status?.kind === StatusKind.tip;

/** The service in words, the suggestion as its last line and, with a month to see, its link. */
function ServiceCard({ tip, results }: Readonly<{ tip: Tip | null; results: boolean }>) {
  return (
    <section
      aria-label={Copy.serviceHeading}
      className="mx-4 rounded-2xl bg-card p-5 shadow-card md:mx-0 md:p-6"
    >
      <h2 className="pb-2 text-lg">{Copy.serviceHeading}</h2>
      <ServiceStatus
        inline
        className="md:[&_ul]:flex md:[&_ul]:flex-wrap md:[&_ul]:gap-x-8 [&_li]:text-sm"
      />
      {tip && <TipLine tip={tip} />}
      {results && <ResultsLink />}
    </section>
  );
}
