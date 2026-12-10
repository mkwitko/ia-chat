import type { FidelityRecord } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import { METRIC_TEXT, METRICS, type Metric } from './grade.ts';
import { overlaps, wilson } from '../wilson.ts';
import { metricCount } from './metrics.ts';

// FID-05: baseline × candidate, same scenarios, with no message content: each metric on both
// sides, the scenarios that regressed (critical ones first and named apart) and those fixed. A
// scenario holds when every run of it ended as expected.

export interface Regression {
  scenario: string;
  severity: Severity;
}

interface Count {
  passed: number;
  total: number;
}

export interface Comparison {
  metrics: { metric: Metric; base: Count; candidate: Count }[];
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
      base: metricCount(base, metric),
      candidate: metricCount(candidate, metric),
    })).filter((row) => row.base.total || row.candidate.total),
    regressions: shared
      .filter((item) => before.get(item.scenario)?.ok === true && !item.ok)
      .map(({ scenario, severity }) => ({ scenario, severity }))
      .sort((a, b) => RANK[a.severity] - RANK[b.severity]),
    fixed: shared
      .filter((item) => before.get(item.scenario)?.ok === false && item.ok)
      .map(({ scenario }) => scenario),
  };
}

const NOISE = ' (dentro da margem de acaso)';

const rate = ({ passed, total }: Count) =>
  total ? `${String(Math.round((passed / total) * PERCENT))}%` : NOT_MEASURED;

/** Both measured and their 95% intervals overlap: the change may be chance alone. */
const noise = (base: Count, candidate: Count) =>
  base.total &&
  candidate.total &&
  overlaps(wilson(base.passed, base.total), wilson(candidate.passed, candidate.total))
    ? NOISE
    : '';

export function compareLines(comparison: Comparison): string[] {
  const critical = comparison.regressions.filter((r) => r.severity === Severity.critical);
  const other = comparison.regressions.filter((r) => r.severity !== Severity.critical);
  return [
    `Regressão crítica: ${critical.map((r) => r.scenario).join(', ') || NONE}`,
    `Outras regressões: ${other.map((r) => r.scenario).join(', ') || NONE}`,
    `Corrigidos: ${comparison.fixed.join(', ') || NONE}`,
    ...comparison.metrics.map(
      (row) =>
        `  ${METRIC_TEXT[row.metric]}: ${rate(row.base)} → ${rate(row.candidate)}${noise(row.base, row.candidate)}`,
    ),
  ];
}
