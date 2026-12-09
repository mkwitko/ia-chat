import type { FidelityRecord } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import { METRIC_TEXT, METRICS, type Metric } from './grade.ts';
import { metricRate } from './metrics.ts';

// FID-05: baseline × candidate, same scenarios, with no message content: each metric on both
// sides, the scenarios that regressed (critical ones first and named apart) and those fixed. A
// scenario holds when every run of it ended as expected.

export interface Regression {
  scenario: string;
  severity: Severity;
}

export interface Comparison {
  metrics: { metric: Metric; base: number | null; candidate: number | null }[];
  regressions: Regression[];
  fixed: string[];
}

const PERCENT = 100;
const NONE = 'nenhum';
const NOT_MEASURED = 'não medido';
const RANK: Readonly<Record<Severity, number>> = { critical: 0, high: 1, medium: 2 };

function holds(records: readonly FidelityRecord[]): Map<string, FidelityRecord & { ok: boolean }> {
  const byScenario = new Map<string, FidelityRecord & { ok: boolean }>();
  for (const record of records) {
    const ok = record.passed === record.expectedPass;
    const seen = byScenario.get(record.scenario);
    byScenario.set(record.scenario, { ...record, ok: (seen?.ok ?? true) && ok });
  }
  return byScenario;
}

export function compare(
  base: readonly FidelityRecord[],
  candidate: readonly FidelityRecord[],
): Comparison {
  const before = holds(base);
  const after = holds(candidate);
  const shared = [...after.values()].filter((item) => before.has(item.scenario));
  return {
    metrics: METRICS.map((metric) => ({
      metric,
      base: metricRate(base, metric),
      candidate: metricRate(candidate, metric),
    })).filter((row) => row.base !== null || row.candidate !== null),
    regressions: shared
      .filter((item) => before.get(item.scenario)?.ok === true && !item.ok)
      .map(({ scenario, severity }) => ({ scenario, severity }))
      .sort((a, b) => RANK[a.severity] - RANK[b.severity]),
    fixed: shared
      .filter((item) => before.get(item.scenario)?.ok === false && item.ok)
      .map(({ scenario }) => scenario),
  };
}

const rate = (value: number | null) =>
  value === null ? NOT_MEASURED : `${String(Math.round(value * PERCENT))}%`;

export function compareLines(comparison: Comparison): string[] {
  const critical = comparison.regressions.filter((r) => r.severity === Severity.critical);
  const other = comparison.regressions.filter((r) => r.severity !== Severity.critical);
  return [
    `Regressão crítica: ${critical.map((r) => r.scenario).join(', ') || NONE}`,
    `Outras regressões: ${other.map((r) => r.scenario).join(', ') || NONE}`,
    `Corrigidos: ${comparison.fixed.join(', ') || NONE}`,
    ...comparison.metrics.map(
      (row) => `  ${METRIC_TEXT[row.metric]}: ${rate(row.base)} → ${rate(row.candidate)}`,
    ),
  ];
}
