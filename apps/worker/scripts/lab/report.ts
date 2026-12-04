import { formatUsd } from '@app/ai/lab';
import { metamorphicMismatches } from './behavior-audit.ts';
import { Cluster, SUGGESTED_FIX } from './findings.ts';
import type { LabRecord } from './job.ts';

// H-85: the run in a few lines, with no message content: pass rate, invariants broken, failure
// clusters with where to look, the cells and personas that fail most, endings and cost. The
// report suggests; it never edits a prompt or production code.

const TOP = 5;
const PERCENT = 100;
const NONE = 'nenhum';
const NOTHING = 0n;

function tally(values: readonly string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

const line = (pairs: readonly [string, number][]) =>
  pairs.map(([value, n]) => `${value} ${String(n)}`).join(', ') || NONE;

const failing = (records: readonly LabRecord[]) => records.filter((record) => !record.passed);

export function reportLines(records: readonly LabRecord[]): string[] {
  if (!records.length) return ['Nenhuma conversa no arquivo de resultados.'];
  const passed = records.length - failing(records).length;
  const findings = records.flatMap((record) => record.findings);
  const clusters = tally(findings.map((item) => item.cluster));
  const microUsd = records.reduce((sum, record) => sum + BigInt(record.microUsd), NOTHING);
  const neurons = records.reduce((sum, record) => sum + record.neurons, 0);
  return [
    `Passaram ${String(passed)}/${String(records.length)} (${String(Math.round((passed / records.length) * PERCENT))}%): invariantes, checagens e juiz.`,
    `Invariantes quebradas: ${line(tally(findings.map((item) => item.invariant)))}`,
    `Checagens heurísticas: ${line(tally(records.flatMap((r) => r.checks.map(kindOf))))}`,
    `Juiz (naturalidade): ${line(tally(records.flatMap((r) => r.judge?.failures ?? [])))}`,
    'Grupos de falha e onde olhar:',
    ...clusters.map(([cluster, n]) => `  ${cluster} ${String(n)}: ${fixFor(cluster)}`),
    `Células que mais falham: ${line(tally(failing(records).map((r) => r.cell)).slice(0, TOP))}`,
    `Personas que mais falham: ${line(tally(failing(records).map((r) => r.persona)).slice(0, TOP))}`,
    `Fim: ${line(tally(records.map((record) => record.endedBy)))}`,
    `Custo medido: ${formatUsd(microUsd)} + ${String(neurons)} Neurons`,
    ...pairLines(records),
  ];
}

const kindOf = (check: string) => check.split(':')[0] ?? check;

function fixFor(cluster: string): string {
  const known = Object.values(Cluster).find((value) => value === cluster);
  return known ? SUGGESTED_FIX[known] : '';
}

/** Behavioral collection: equivalent wordings that ended differently in the database. */
function pairLines(records: readonly LabRecord[]): string[] {
  if (!records.some((record) => record.pair)) return [];
  const mismatches = metamorphicMismatches(records);
  return [`Pares metamórficos divergentes: ${mismatches.join('; ') || NONE}`];
}
