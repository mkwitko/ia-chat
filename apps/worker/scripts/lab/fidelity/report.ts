import { formatUsd, type Cost } from '@app/ai/lab';
import { RunSource, type FidelityRecord } from '../record.ts';
import { batteryMismatches, GATE_TEXT, released, type GateResult } from './gates.ts';
import { metricLines } from './metrics.ts';

// FID-05: the report's sections, with no message content: the tape battery, the metrics per
// source and model, the gates and the release verdict. Lab report.ts stays for `pnpm lab`.

const RELEASED = 'Liberação: aprovada.';
const BLOCKED = 'Liberação: reprovada ("não medido" conta como reprovado).';

export const SOURCE_TEXT: Readonly<Record<RunSource, string>> = {
  tape_good: 'fita boa (o código não pode bloquear)',
  tape_worst: 'fita ruim (o código segura ou a bateria pega)',
  live: 'ao vivo',
};

export function batteryLines(tapes: readonly FidelityRecord[]): string[] {
  const wrong = batteryMismatches(tapes);
  const scenarios = new Set(tapes.map((record) => record.scenario)).size;
  return [
    `Bateria com fitas (código, sem rede): ${String(tapes.length - wrong.length)}/${String(tapes.length)} execuções como declarado, ${String(scenarios)} cenários.`,
    ...wrong.map(
      (record) =>
        `  ${record.scenario} [${SOURCE_TEXT[record.source]}]: ${String(record.failures.length)} falha(s): ${record.failures.join('; ') || 'passou, mas devia falhar'}`,
    ),
  ];
}

/** Metrics apart per group: each tape, then each live model. */
export function metricSections(records: readonly FidelityRecord[]): string[] {
  const groups = new Map<string, FidelityRecord[]>();
  for (const record of records) {
    const key =
      record.source === RunSource.live
        ? `${SOURCE_TEXT.live} ${record.run.model}`
        : SOURCE_TEXT[record.source];
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups].flatMap(([name, mine]) => [`Métricas, ${name}:`, ...metricLines(mine)]);
}

export function gateLines(title: string, gates: readonly GateResult[]): string[] {
  return [
    `Portões de liberação (H-146), ${title}:`,
    ...gates.map((gate) => `  ${GATE_TEXT[gate.id]}: ${gate.status} (${gate.detail})`),
    released(gates) ? RELEASED : BLOCKED,
  ];
}

export const costText = (label: string, cost: Cost): string =>
  `${label}: ${formatUsd(cost.microUsd)} no gateway (Jev à parte, chave própria)`;
