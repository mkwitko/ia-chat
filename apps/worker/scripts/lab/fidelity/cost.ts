import { ToolName } from '@app/agent';
import { formatUsd } from '@app/ai/lab';
import { RunSource, type FidelityRecord } from '../record.ts';
import { ScenarioCategory } from '../scenario/schema.ts';
import { Grader, Metric } from './grade.ts';
import { variantOf } from './tags.ts';

// H-172: cost per correctly completed task, per model, from the records alone (offline). A task
// is correct only when the run passed and every critical grade passed (effect in the database,
// tool accuracy, action claim, claim support, policy); "no handoff" is not enough, and the
// handoff rate is shown apart. The whole spend of a model (wrong runs too) is spread over its
// correct tasks: a cheap model that fails a lot is not cheap. No message content.

export const CRITICAL_METRICS: ReadonlySet<Metric> = new Set([
  Metric.effect,
  Metric.toolAccuracy,
  Metric.actionClaim,
  Metric.claimSupport,
  Metric.policy,
]);

export const Dimension = {
  severity: 'severity',
  category: 'category',
  variant: 'variant',
} as const;
export type Dimension = (typeof Dimension)[keyof typeof Dimension];

const DIMENSION_TEXT: Readonly<Record<Dimension, string>> = {
  severity: 'por gravidade',
  category: 'por categoria',
  variant: 'por variante',
};

const NOTHING = 0n;
const ONE = 1n;
const PER_THOUSAND = 1000n;
const PERCENT = 100;
const P50 = 50;
const P95 = 95;
const MS_PER_SECOND = 1000;
const NOT_MEASURED = 'não medido';
const NO_CORRECT = 'sem tarefa correta';

// H-184: only the deterministic grades decide. The judge's verdicts are advisory until the rubric
// is validated (H-136) and do not decide `passed` either; counting them made a run that passed
// with every deterministic grade passing show as "0/3 corretas".
export const isCorrect = (record: FidelityRecord): boolean =>
  record.passed &&
  record.grades.every(
    (g) => g.passed || g.grader !== Grader.deterministic || !CRITICAL_METRICS.has(g.metric),
  );

const isHandoff = (record: FidelityRecord): boolean =>
  record.run.toolsCalled.includes(ToolName.handoff);

/** Nearest-rank percentile of a list of numbers; null for an empty list. */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / PERCENT) * sorted.length) - 1)] ?? null;
}

export interface CostStats {
  runs: number;
  /** Runs of the booking category (the denominator of the per-booking cost). */
  bookings: number;
  correct: number;
  handoffs: number;
  microUsd: bigint;
  tokens: { input: number; output: number };
  calls: number;
  retries: number;
  successRate: number | null;
  handoffRate: number | null;
  /** The model's whole spend over its correct tasks, per 1,000; null with none correct. */
  microPer1000Correct: bigint | null;
  /** Spend of the booking runs over the correct booking runs; null with none correct. */
  microPerCorrectBooking: bigint | null;
  p50: number | null;
  p95: number | null;
}

const sum = (records: readonly FidelityRecord[], pick: (r: FidelityRecord) => number): number =>
  records.reduce((total, record) => total + pick(record), 0);

const microOf = (records: readonly FidelityRecord[]): bigint =>
  records.reduce((total, record) => total + BigInt(record.run.microUsd), NOTHING);

const spread = (records: readonly FidelityRecord[], per: bigint): bigint | null => {
  const correct = BigInt(records.filter(isCorrect).length);
  return correct ? (microOf(records) * per) / correct : null;
};

export function costStats(records: readonly FidelityRecord[]): CostStats {
  const runs = records.length;
  const latencies = records.map((record) => record.run.latencyMs);
  const bookings = records.filter((record) => record.category === ScenarioCategory.booking);
  const handoffs = records.filter(isHandoff).length;
  const correct = records.filter(isCorrect).length;
  return {
    runs,
    bookings: bookings.length,
    correct,
    handoffs,
    microUsd: microOf(records),
    tokens: {
      input: sum(records, (r) => r.run.tokens.input),
      output: sum(records, (r) => r.run.tokens.output),
    },
    calls: sum(records, (r) => r.run.calls ?? 0),
    retries: sum(records, (r) => r.run.retries ?? 0),
    successRate: runs ? correct / runs : null,
    handoffRate: runs ? handoffs / runs : null,
    microPer1000Correct: spread(records, PER_THOUSAND),
    microPerCorrectBooking: spread(bookings, ONE),
    p50: percentile(latencies, P50),
    p95: percentile(latencies, P95),
  };
}

const keyOf: Readonly<Record<Dimension, (record: FidelityRecord) => string>> = {
  severity: (record) => record.severity,
  category: (record) => record.category,
  variant: (record) => variantOf(record.scenario),
};

/** Stats per bucket of one complexity dimension, in order of first appearance. */
export function breakdown(
  records: readonly FidelityRecord[],
  dimension: Dimension,
): Map<string, CostStats> {
  const groups = new Map<string, FidelityRecord[]>();
  for (const record of records) {
    const key = keyOf[dimension](record);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return new Map([...groups].map(([key, mine]) => [key, costStats(mine)]));
}

/** The live records of each model, in order of first appearance. */
export function liveByModel(records: readonly FidelityRecord[]): Map<string, FidelityRecord[]> {
  const models = new Map<string, FidelityRecord[]>();
  for (const record of records.filter((r) => r.source === RunSource.live))
    models.set(record.run.model, [...(models.get(record.run.model) ?? []), record]);
  return models;
}

const percent = (value: number | null): string =>
  value === null ? NOT_MEASURED : `${String(Math.round(value * PERCENT))}%`;

const seconds = (ms: number | null): string =>
  ms === null ? NOT_MEASURED : `${(ms / MS_PER_SECOND).toFixed(1)}s`;

const usd = (micro: bigint | null): string => (micro === null ? NO_CORRECT : formatUsd(micro));

/** One bucket on one line: success, cost per 1,000 correct, per correct booking, handoff, latency. */
export const statsText = (stats: CostStats): string =>
  `${String(stats.correct)}/${String(stats.runs)} corretas (${percent(stats.successRate)}), ` +
  `${usd(stats.microPer1000Correct)} por 1.000 corretas, ` +
  (stats.bookings ? `${usd(stats.microPerCorrectBooking)} por agendamento correto, ` : '') +
  `transferência ${percent(stats.handoffRate)}, latência p50 ${seconds(stats.p50)} p95 ${seconds(stats.p95)}`;

const usageText = (stats: CostStats): string =>
  `${String(stats.calls)} chamadas, ${String(stats.retries)} retentativas, ` +
  `${String(stats.tokens.input)} tokens de entrada, ${String(stats.tokens.output)} de saída`;

/** The report section: per live model, then the same split by severity, category and variant. */
export function costLines(records: readonly FidelityRecord[]): string[] {
  const models = liveByModel(records);
  if (!models.size) return ['Custo por tarefa correta (H-172): não medido (sem registro ao vivo).'];
  return [
    'Custo por tarefa correta (H-172; correta = todo grade crítico passou, não só sem transferência):',
    ...[...models].flatMap(([model, mine]) => [
      `  ${model}: ${statsText(costStats(mine))}`,
      `    gasto real no gateway: ${formatUsd(costStats(mine).microUsd)} (${usageText(costStats(mine))})`,
      ...Object.values(Dimension).flatMap((dimension) => [
        `    ${DIMENSION_TEXT[dimension]}:`,
        ...[...breakdown(mine, dimension)].map(
          ([bucket, stats]) => `      ${bucket}: ${statsText(stats)}`,
        ),
      ]),
    ]),
  ];
}

const delta = (base: string, candidate: string): string => `${base} → ${candidate}`;

/** `--baseline`: success, cost per 1,000 correct, handoff and p95 for each candidate model. */
export function costCompareLines(
  base: readonly FidelityRecord[],
  candidate: readonly FidelityRecord[],
): string[] {
  const before = liveByModel(base);
  const only = before.size === 1 ? [...before.values()][0] : undefined;
  return [...liveByModel(candidate)].flatMap(([model, mine]) => {
    const earlier = before.get(model) ?? only;
    if (!earlier) return [];
    const [a, b] = [costStats(earlier), costStats(mine)];
    return [
      `  Custo ${model}: ${delta(usd(a.microPer1000Correct), usd(b.microPer1000Correct))} por 1.000 corretas; ` +
        `sucesso ${delta(percent(a.successRate), percent(b.successRate))}; ` +
        `transferência ${delta(percent(a.handoffRate), percent(b.handoffRate))}; ` +
        `p95 ${delta(seconds(a.p95), seconds(b.p95))}`,
    ];
  });
}
