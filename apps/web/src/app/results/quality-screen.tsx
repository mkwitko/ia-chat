import { ChevronRight } from 'lucide-react';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Link } from 'react-router';
import { Route } from '@/routes';
import { FeatureKey, useFeatureOn } from '../features/features-api';
import { LoadError } from '../inbox/query-states';
import { Screen } from '../screens/screen';
import { CardList, Note, Section } from '../screens/section';
import { CountMetric, DurationMetric, MetricGrid, RateMetric } from './metric';
import { useQuality, type QualityWeek } from './quality-api';
import { QualityCopy as Copy } from './quality-copy';
import { ResultsCopy } from './results-copy';
import { durationOf, rateOf } from './results-model';

/** Spec 10, "Resultados › Qualidade da semana": only when the Pro feature is on (feature switch). */
export function QualityLink() {
  if (!useFeatureOn(FeatureKey.qualityReport)) return null;
  return (
    <Link
      to={Route.quality}
      className="mx-4 mt-4 flex min-h-11 items-center justify-between rounded-xl bg-card shadow-card px-4 text-sm font-medium md:mx-0"
    >
      {Copy.link}
      <ChevronRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

export function QualityScreen() {
  const quality = useQuality();
  return (
    <Screen back={{ to: Route.results, label: Copy.back }} title={Copy.title} hint={Copy.hint}>
      {quality.isPending && <CardSkeleton />}
      {quality.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void quality.refetch()} />
      )}
      {quality.data && !quality.data.week && <Note>{Copy.empty}</Note>}
      {quality.data?.week && <Week week={quality.data.week} minSample={quality.data.minSample} />}
    </Screen>
  );
}

function Week({ week, minSample }: Readonly<{ week: QualityWeek; minSample: number }>) {
  const { firstResponse } = week;
  return (
    <div className="pb-6">
      <Section title={Copy.week(week.weekStart.split('-').reverse().join('/'))}>
        <MetricGrid>
          <CountMetric {...ResultsCopy.conversations} count={week.conversations} />
          <RateMetric
            title={ResultsCopy.escalation.title}
            rate={rateOf(week.handedOff, week.conversations, minSample)}
            detail={ResultsCopy.escalation.counts(week.handedOff, week.conversations)}
          />
          <CountMetric title={Copy.unanswered.title} count={week.unanswered} />
          <CountMetric title={Copy.validationBlocks.title} count={week.validationBlocks} />
          <DurationMetric
            {...ResultsCopy.firstResponse}
            duration={durationOf(firstResponse.medianSeconds, firstResponse.sample, minSample)}
            sampleNote={ResultsCopy.firstResponse.sample}
          />
        </MetricGrid>
      </Section>
      {week.satisfaction && <Satisfaction counts={week.satisfaction} />}
      <Suggestions suggestions={week.suggestions} />
    </div>
  );
}

function Satisfaction({ counts }: Readonly<{ counts: NonNullable<QualityWeek['satisfaction']> }>) {
  return (
    <Section title={Copy.satisfactionTitle}>
      <Note>{Copy.satisfactionHint}</Note>
      <MetricGrid>
        <CountMetric title={Copy.great.title} count={counts.great} />
        <CountMetric title={Copy.good.title} count={counts.good} />
        <CountMetric title={Copy.poor.title} count={counts.poor} />
      </MetricGrid>
    </Section>
  );
}

function Suggestions({ suggestions }: Readonly<{ suggestions: QualityWeek['suggestions'] }>) {
  return (
    <Section title={Copy.suggestionsTitle}>
      <Note>{suggestions.length > 0 ? Copy.suggestionsHint : Copy.suggestionsEmpty}</Note>
      {suggestions.length > 0 && (
        <CardList>
          {suggestions.map(({ id, question, count }) => (
            <li key={id} className="grid gap-1 px-4 py-3">
              <p>{question}</p>
              <p className="text-sm text-muted-foreground">{Copy.times(count)}</p>
            </li>
          ))}
        </CardList>
      )}
      {suggestions.length > 0 && (
        <Link
          to={Route.knowledge}
          className="flex min-h-11 w-fit items-center px-4 text-sm font-medium underline underline-offset-4 md:px-0"
        >
          {Copy.answer}
        </Link>
      )}
    </Section>
  );
}
