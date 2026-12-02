import { formatCents } from '@/lib/money';
import { StageLabel } from '../customers/customers-labels';
import { Metric, RateMetric } from './metric';
import { PilotCopy as Copy } from './pilot-copy';
import type { ResultsView } from './results-api';
import { ResultsCopy } from './results-copy';
import { rateOf } from './results-model';

// Spec 11 metrics 2, 4, 7, 11 and 15 (H-62), placed in the report's sections.

type Props = Readonly<{ results: ResultsView }>;

export const PilotKind = {
  waiting: 'waiting',
  resolved: 'resolved',
  conversion: 'conversion',
} as const;
type PilotKind = (typeof PilotKind)[keyof typeof PilotKind];

/** One of metrics 2 (waiting now), 4 (resolved by the assistant) or 7 (new contacts who booked). */
export function PilotMetric({
  results,
  kind,
}: Readonly<{ results: ResultsView; kind: PilotKind }>) {
  const { waiting, minSample } = results;
  if (kind === PilotKind.waiting)
    return (
      <Metric
        title={Copy.waiting.title}
        value={String(waiting.count)}
        detail={Copy.waiting.detail(waiting.afterHours)}
      />
    );
  const { part, total } =
    kind === PilotKind.resolved ? results.resolvedByAssistant : results.leadConversion;
  const copy = kind === PilotKind.resolved ? Copy.resolved : Copy.conversion;
  return (
    <RateMetric
      title={copy.title}
      rate={rateOf(part, total, minSample)}
      detail={copy.counts(part, total)}
    />
  );
}

/** Metric 15: cost per conversation; under the minimum sample only the counts. */
export function CostMetric({ results }: Props) {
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

/** Metric 11: contacts by current stage and time in it, as a block inside the report. */
export function StageList({ results }: Props) {
  return (
    <div className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card">
      <p className="font-semibold">{Copy.stages.title}</p>
      <ul className="grid divide-y">
        {results.byStage.map(({ stage, count, medianDays }) => (
          <li key={stage} className="flex min-h-11 items-center justify-between gap-3 py-2">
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
      </ul>
    </div>
  );
}
