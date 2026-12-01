import { useState } from 'react';
import { Route } from '@/routes';
import { OriginLabel } from '../customers/customers-labels';
import { LoadError } from '../inbox/query-states';
import { MoreOptions } from '../screens/editor-screen';
import { ChoicePills } from '../screens/choice-pills';
import { Screen } from '../screens/screen';
import { HelpArticle } from '../screens/screen-help';
import { CardList, Note, Section } from '../screens/section';
import { CountMetric, DurationMetric, MetricGrid, MetricGridSkeleton, RateMetric } from './metric';
import { QualityLink } from './quality-screen';
import { ResultsCharts } from './results-charts';
import { RecoveredCard, RecoveredWeeks } from './recovered';
import { RecoveredCopy } from './recovered-copy';
import { Period, useResults, type ResultsView } from './results-api';
import { ResultsCopy as Copy } from './results-copy';
import { durationOf, rateOf } from './results-model';
import { HowWeCount } from './results-how';
import { PilotMetrics, StageSection } from './pilot-metrics';
import { TeamResults } from './results-team';

const PERIODS = [Period.month, Period.lastMonth, Period.last90Days] as const;
/** Spec 10, "Resultados": counts first; rates only with enough sample, always with the formula. */
export function ResultsScreen() {
  const [period, setPeriod] = useState<Period>(Period.month);
  const results = useResults(period);
  return (
    <Screen
      back={{ to: Route.more, label: Copy.back, className: 'mt-3 -mb-3 px-4 md:hidden' }}
      title={Copy.title}
      help={HelpArticle.results}
      hint={Copy.hint}
    >
      <PeriodPicker value={period} onChange={setPeriod} />
      <QualityLink />
      {results.isPending && <MetricGridSkeleton />}
      {results.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void results.refetch()} />
      )}
      {results.data && <Content results={results.data} />}
    </Screen>
  );
}

function PeriodPicker({
  value,
  onChange,
}: Readonly<{ value: Period; onChange: (period: Period) => void }>) {
  return (
    <ChoicePills
      name="results-period"
      legend={Copy.periodLabel}
      options={PERIODS.map((period) => ({ value: period, label: Copy.periods[period] }))}
      value={value}
      onChange={onChange}
      compact
    />
  );
}

function Content({ results }: Readonly<{ results: ResultsView }>) {
  return (
    <div className="pb-10">
      {results.recoveredMoney && (
        <RecoveredSection money={results.recoveredMoney} minSample={results.minSample} />
      )}
      <ResultsCharts results={results} />
      <MainSection results={results} />
      <TeamResults team={results.byProfessional} />
      <div className="px-4 pt-8 md:px-0">
        <MoreOptions flush label={Copy.allNumbers}>
          {results.recoveredMoney && (
            <RecoveredWeeks
              weeks={results.recoveredMoney.weeks}
              withMoney={results.recoveredMoney.count >= results.minSample}
            />
          )}
          <MetricGrid>
            <CountMetric {...Copy.newContacts} count={results.newContacts} />
            <EscalationMetric results={results} />
            <AgendaMetrics results={results} />
            <PilotMetrics results={results} />
          </MetricGrid>
          <OriginSection results={results} />
          <StageSection results={results} />
        </MoreOptions>
      </div>
      <div className="px-4 pt-4 md:px-0">
        <HowWeCount dataSince={results.dataSince} />
      </div>
    </div>
  );
}

function MainSection({ results }: Readonly<{ results: ResultsView }>) {
  return (
    <Section title={Copy.mainTitle}>
      <MetricGrid>
        <CountMetric {...Copy.conversations} count={results.conversations} />
        <CountMetric {...Copy.booked} count={results.appointments.booked} />
        <NoShowMetric results={results} />
        <ResponseMetrics results={results} />
      </MetricGrid>
      <p className="px-4 pt-3 text-sm text-muted-foreground md:px-0">{Copy.bookedNote}</p>
    </Section>
  );
}

interface RecoveredProps {
  money: NonNullable<ResultsView['recoveredMoney']>;
  minSample: number;
}

function RecoveredSection({ money, minSample }: Readonly<RecoveredProps>) {
  const { count, valueCents, afterHours } = money;
  const figure = { count, valueCents, afterHours, minSample };
  return (
    <div className="pt-4">
      <RecoveredCard title={RecoveredCopy.resultsTitle} figure={figure} />
    </div>
  );
}

function ResponseMetrics({ results }: Readonly<{ results: ResultsView }>) {
  const { minSample, firstResponse } = results;
  return (
    <DurationMetric
      {...Copy.firstResponse}
      duration={durationOf(firstResponse.medianSeconds, firstResponse.sample, minSample)}
      sampleNote={Copy.firstResponse.sample}
    />
  );
}

function NoShowMetric({ results }: Readonly<{ results: ResultsView }>) {
  const { attended, noShow, unmarked } = results.attendance;
  return (
    <RateMetric
      title={Copy.noShow.title}
      rate={rateOf(noShow, attended + noShow, results.minSample)}
      detail={Copy.noShow.counts(noShow, attended + noShow, unmarked)}
    />
  );
}

function EscalationMetric({ results }: Readonly<{ results: ResultsView }>) {
  const { handedOff, total } = results.escalation;
  return (
    <RateMetric
      title={Copy.escalation.title}
      rate={rateOf(handedOff, total, results.minSample)}
      detail={Copy.escalation.counts(handedOff, total)}
    />
  );
}

function AgendaMetrics({ results }: Readonly<{ results: ResultsView }>) {
  return (
    <>
      <CountMetric {...Copy.rescheduled} count={results.appointments.rescheduled} />
      <CountMetric {...Copy.cancelled} count={results.appointments.cancelled} />
      <CountMetric {...Copy.recovered} count={results.recovered} />
      <CountMetric {...Copy.repeatBookings} count={results.repeatBookings} />
    </>
  );
}

function OriginSection({ results }: Readonly<{ results: ResultsView }>) {
  return (
    <Section title={Copy.originTitle}>
      {results.byOrigin.length === 0 && <Note>{Copy.originEmpty}</Note>}
      <CardList>
        {results.byOrigin.map(({ origin, count }) => (
          <li key={origin} className="flex min-h-11 items-center justify-between px-4 py-2">
            <span>{OriginLabel[origin]}</span>
            <span className="font-semibold tabular-nums">{count}</span>
          </li>
        ))}
        <li className="flex min-h-11 items-center justify-between px-4 py-2">
          <span>{Copy.referrals.title}</span>
          <span className="font-semibold tabular-nums">{results.referrals}</span>
        </li>
      </CardList>
    </Section>
  );
}
