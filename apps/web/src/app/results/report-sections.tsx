import type { ReactNode } from 'react';
import { CalendarDays, MessageCircle, Users, Wallet, type LucideIcon } from 'lucide-react';
import { OriginLabel } from '../customers/customers-labels';
import { HeardFromCard } from './heard-from-card';
import { CountMetric, DurationMetric, MetricRow, RateMetric } from './metric';
import { CostMetric, PilotKind, PilotMetric, StageList } from './pilot-metrics';
import { AttendanceCard, ChartCard, StackedBar, WhoAnsweredCard } from './results-charts';
import type { ResultsView } from './results-api';
import { ResultsCopy as Copy } from './results-copy';
import { durationOf, rateOf } from './results-model';

// Owner, 02/12/2026: Início has the month at a glance; Resultados is the full report, every
// section open, each a card with its numbers and its drawing.

/** Flattens the cards inside a section card into soft blocks (same rule as the editors). */
const SECTION =
  'panel grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6 [&_.bg-card]:bg-muted/50 [&_.shadow-card]:shadow-none';

export interface SectionProps {
  results: ResultsView;
  /** Last month, to set under this month's counts; absent for the other periods. */
  previous?: ResultsView | undefined;
}

export function ReportSection({
  title,
  icon: Icon,
  children,
}: Readonly<{ title: string; icon: LucideIcon; children: ReactNode }>) {
  return (
    <section className={SECTION}>
      <h2 className="flex items-center gap-3 text-lg">
        <span className="grid size-10 place-items-center rounded-xl bg-jade-soft text-jade-ink">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const lastMonth = (count: number | undefined) =>
  count === undefined ? undefined : Copy.lastMonth(count);

export function ConversationsSection({ results, previous }: Readonly<SectionProps>) {
  const { minSample, firstResponse, escalation } = results;
  return (
    <ReportSection title={Copy.sections.conversations} icon={MessageCircle}>
      <MetricRow>
        <CountMetric
          {...Copy.conversations}
          count={results.conversations}
          note={lastMonth(previous?.conversations)}
        />
        <DurationMetric
          {...Copy.firstResponse}
          duration={durationOf(firstResponse.medianSeconds, firstResponse.sample, minSample)}
          sampleNote={Copy.firstResponse.sample}
        />
        <RateMetric
          title={Copy.escalation.title}
          rate={rateOf(escalation.handedOff, escalation.total, minSample)}
          detail={Copy.escalation.counts(escalation.handedOff, escalation.total)}
        />
        <PilotMetric results={results} kind={PilotKind.waiting} />
        <PilotMetric results={results} kind={PilotKind.resolved} />
      </MetricRow>
      <WhoAnsweredCard results={results} />
    </ReportSection>
  );
}

export function AgendaSection({ results, previous }: Readonly<SectionProps>) {
  const { attended, noShow, unmarked } = results.attendance;
  return (
    <ReportSection title={Copy.sections.agenda} icon={CalendarDays}>
      <MetricRow>
        <CountMetric
          {...Copy.booked}
          count={results.appointments.booked}
          note={lastMonth(previous?.appointments.booked)}
        />
        <RateMetric
          title={Copy.noShow.title}
          rate={rateOf(noShow, attended + noShow, results.minSample)}
          detail={Copy.noShow.counts(noShow, attended + noShow, unmarked)}
        />
        <CountMetric {...Copy.rescheduled} count={results.appointments.rescheduled} />
        <CountMetric {...Copy.cancelled} count={results.appointments.cancelled} />
        <CountMetric {...Copy.repeatBookings} count={results.repeatBookings} />
      </MetricRow>
      <AttendanceCard results={results} />
      <p className="text-sm text-muted-foreground">{Copy.bookedNote}</p>
    </ReportSection>
  );
}

export function ClientsSection({ results, previous }: Readonly<SectionProps>) {
  return (
    <ReportSection title={Copy.sections.clients} icon={Users}>
      <MetricRow>
        <CountMetric
          {...Copy.newContacts}
          count={results.newContacts}
          note={lastMonth(previous?.newContacts)}
        />
        <PilotMetric results={results} kind={PilotKind.conversion} />
        <CountMetric {...Copy.recovered} count={results.recovered} />
        <CountMetric {...Copy.referrals} count={results.referrals} />
      </MetricRow>
      <div className="grid gap-4 md:grid-cols-2">
        <OriginCard results={results} />
        <StageList results={results} />
        <HeardFromCard results={results} />
      </div>
    </ReportSection>
  );
}

const QUIET_TONE = 'bg-line-strong';
const ORIGIN_TONES = ['bg-jade', 'bg-sun', 'bg-foreground', QUIET_TONE, 'bg-jade-soft'];

/** Where the period's new contacts came from, as one bar with a legend. */
function OriginCard({ results }: Readonly<{ results: ResultsView }>) {
  if (results.byOrigin.length === 0)
    return (
      <div className="grid content-start gap-2 rounded-2xl bg-card p-5 shadow-card">
        <p className="font-semibold">{Copy.originTitle}</p>
        <p className="text-sm text-muted-foreground">{Copy.originEmpty}</p>
      </div>
    );
  const parts = results.byOrigin.map(({ origin, count }, index) => ({
    label: OriginLabel[origin],
    count,
    tone: ORIGIN_TONES[index % ORIGIN_TONES.length] ?? QUIET_TONE,
  }));
  return (
    <ChartCard title={Copy.originTitle} parts={parts}>
      <StackedBar parts={parts} />
    </ChartCard>
  );
}

export function MoneySection({
  results,
  children,
}: Readonly<SectionProps & { children: ReactNode }>) {
  return (
    <ReportSection title={Copy.sections.money} icon={Wallet}>
      {children}
      <MetricRow>
        <CostMetric results={results} />
      </MetricRow>
    </ReportSection>
  );
}
