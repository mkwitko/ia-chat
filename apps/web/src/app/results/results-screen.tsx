import { useState } from 'react';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { ChoicePills } from '../screens/choice-pills';
import { RiseBlock } from '../screens/rise';
import { Screen } from '../screens/screen';
import { HelpArticle } from '../screens/screen-help';
import { AskLink } from './ask-screen';
import { JourneySection } from './journey-section';
import { MetricGridSkeleton } from './metric';
import { QualityLink } from './quality-screen';
import {
  AgendaSection,
  ClientsSection,
  ConversationsSection,
  MoneySection,
} from './report-sections';
import { Attribution } from './attribution';
import { RecoveredCard, RecoveredWeeks } from './recovered';
import { RecoveredCopy } from './recovered-copy';
import { Period, useResults, type ResultsView } from './results-api';
import { ResultsCopy as Copy } from './results-copy';
import { HowWeCount } from './results-how';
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
      <AskLink />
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
  // Only "Este mês" sets last month under its counts; the other periods have no earlier one here.
  const previous = useResults(Period.lastMonth).data;
  const shown = results.period === Period.month ? previous : undefined;
  return (
    <div className="grid gap-6 pt-6 pb-10">
      <RiseBlock>
        <ConversationsSection results={results} previous={shown} />
      </RiseBlock>
      <RiseBlock index={1}>
        <AgendaSection results={results} previous={shown} />
      </RiseBlock>
      <RiseBlock index={2}>
        <ClientsSection results={results} previous={shown} />
      </RiseBlock>
      <JourneySection period={results.period} index={3} />
      {results.recoveredMoney && (
        <RiseBlock index={4}>
          <MoneySection results={results}>
            <RecoveredSection money={results.recoveredMoney} minSample={results.minSample} />
            {results.attribution && (
              <Attribution figures={results.attribution} minSample={results.minSample} />
            )}
          </MoneySection>
        </RiseBlock>
      )}
      <TeamResults team={results.byProfessional} />
      <div className="px-4 md:px-0">
        <HowWeCount dataSince={results.dataSince} />
      </div>
    </div>
  );
}

interface RecoveredProps {
  money: NonNullable<ResultsView['recoveredMoney']>;
  minSample: number;
}

/** The recovered money and its weeks, inside the "Dinheiro" card. */
function RecoveredSection({ money, minSample }: Readonly<RecoveredProps>) {
  const { count, valueCents, afterHours, feeCents, weeks } = money;
  const figure = { count, valueCents, afterHours, feeCents, minSample };
  return (
    <>
      <RecoveredCard title={RecoveredCopy.resultsTitle} figure={figure} />
      <RecoveredWeeks weeks={weeks} withMoney={count >= minSample} />
    </>
  );
}
