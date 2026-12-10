import type { FidelityRecord } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import { rateText } from '../wilson.ts';
import { METRIC_TEXT, METRICS, type Metric } from './grade.ts';

// FID-05 (H-145): the metrics always apart, per metric and severity; grounding (claim support)
// apart from completeness (critical omission), false confidence apart from needless abstention.
// No overall score: an average would hide a critical failure.

export interface MetricRow {
  metric: Metric;
  severity: Severity;
  passed: number;
  failed: number;
}

const NOT_MEASURED = 'não medido';
const SEVERITIES = Object.values(Severity);

export function metricRows(records: readonly FidelityRecord[]): MetricRow[] {
  const rows = new Map<string, MetricRow>();
  for (const { severity, grades } of records)
    for (const { metric, passed } of grades) {
      const key = `${metric}/${severity}`;
      const row = rows.get(key) ?? { metric, severity, passed: 0, failed: 0 };
      if (passed) row.passed += 1;
      else row.failed += 1;
      rows.set(key, row);
    }
  return [...rows.values()];
}

/** Passing and graded counts of one metric (every severity). */
export function metricCount(
  records: readonly FidelityRecord[],
  metric: Metric,
): { passed: number; total: number } {
  const rows = metricRows(records).filter((row) => row.metric === metric);
  return {
    passed: rows.reduce((sum, row) => sum + row.passed, 0),
    total: rows.reduce((sum, row) => sum + row.passed + row.failed, 0),
  };
}

/** Share of passing grades of one metric (every severity), or null when not measured. */
export function metricRate(records: readonly FidelityRecord[], metric: Metric): number | null {
  const { passed, total } = metricCount(records, metric);
  return total ? passed / total : null;
}

const cell = (row: MetricRow) => `${row.severity} ${rateText(row.passed, row.passed + row.failed)}`;

/** One line per metric: "passed/graded" per severity, or "não medido". */
export function metricLines(records: readonly FidelityRecord[]): string[] {
  const rows = metricRows(records);
  return METRICS.map((metric) => {
    const mine = SEVERITIES.flatMap((severity) =>
      rows.filter((row) => row.metric === metric && row.severity === severity),
    );
    return `  ${METRIC_TEXT[metric]}: ${mine.map(cell).join(', ') || NOT_MEASURED}`;
  });
}
