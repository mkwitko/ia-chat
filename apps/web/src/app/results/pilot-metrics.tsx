import { formatCents } from '@/lib/money';
import { StageLabel } from '../customers/customers-labels';
import { CardList, Section } from '../screens/section';
import { Metric, RateMetric } from './metric';
import { PilotCopy as Copy } from './pilot-copy';
import type { ResultsView } from './results-api';
import { ResultsCopy } from './results-copy';
import { rateOf } from './results-model';

// Spec 11 metrics 2, 4, 7 and 15 as cells of the "Ver todos os números" grid (H-62).

type Props = Readonly<{ results: ResultsView }>;

export function PilotMetrics({ results }: Props) {
  const { waiting, resolvedByAssistant: resolved, leadConversion: conversion, minSample } = results;
  return (
    <>
      <Metric
        title={Copy.waiting.title}
        value={String(waiting.count)}
        detail={Copy.waiting.detail(waiting.afterHours)}
      />
      <RateMetric
        title={Copy.resolved.title}
        rate={rateOf(resolved.part, resolved.total, minSample)}
        detail={Copy.resolved.counts(resolved.part, resolved.total)}
      />
      <RateMetric
        title={Copy.conversion.title}
        rate={rateOf(conversion.part, conversion.total, minSample)}
        detail={Copy.conversion.counts(conversion.part, conversion.total)}
      />
      <CostMetric results={results} />
    </>
  );
}

/** Metric 15: cost per conversation; under the minimum sample only the counts. */
function CostMetric({ results }: Props) {
  const { aiCostCents, conversations, minSample } = results;
  const detail = conversations === 0 ? Copy.cost.none : Copy.cost.total(aiCostCents, conversations);
  if (conversations === 0 || conversations < minSample)
    return (
      <Metric title={Copy.cost.title} value={ResultsCopy.insufficient} missing detail={detail} />
    );
  return (
    <Metric
      title={Copy.cost.title}
      value={formatCents(Math.round(aiCostCents / conversations))}
      detail={detail}
    />
  );
}

/** Metric 11: contacts by current stage and time in it. */
export function StageSection({ results }: Props) {
  return (
    <Section title={Copy.stages.title}>
      <CardList>
        {results.byStage.map(({ stage, count, medianDays }) => (
          <li key={stage} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2">
            <span>{StageLabel[stage]}</span>
            <span className="text-right">
              <span className="font-semibold tabular-nums">{count}</span>
              {count > 0 && medianDays !== null && (
                <span className="block text-sm text-muted-foreground">
                  {Copy.stages.days(medianDays)}
                </span>
              )}
            </span>
          </li>
        ))}
      </CardList>
    </Section>
  );
}
