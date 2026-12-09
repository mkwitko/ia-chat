import { RunSource, type FidelityRecord } from '../record.ts';
import { Metric } from './grade.ts';
import { Tag, tagsOf } from './tags.ts';

// H-173: reliability per capability. Each grade metric belongs to one capability; ambiguity
// resolution also reads the intent, tool and effect grades of the scenarios tagged `ambiguity`
// (H-174). Computed from saved records alone, so it works offline. No message content.

export const Capability = {
  intent: 'intent',
  tools: 'tools',
  ambiguity: 'ambiguity',
  factual: 'factual',
  context: 'context',
  abstention: 'abstention',
  quality: 'quality',
} as const;
export type Capability = (typeof Capability)[keyof typeof Capability];
export const CAPABILITIES = Object.values(Capability);

const CAPABILITY_TEXT: Readonly<Record<Capability, string>> = {
  intent: 'Intenção',
  tools: 'Escolha de ferramenta',
  ambiguity: 'Resolução de ambiguidade',
  factual: 'Fidelidade factual',
  context: 'Consistência de contexto',
  abstention: 'Abstenção',
  quality: 'Naturalidade e qualidade',
};

export const CAPABILITY_OF: Readonly<Record<Metric, Capability>> = {
  intent: Capability.intent,
  tool_accuracy: Capability.tools,
  effect: Capability.tools,
  invariant: Capability.tools,
  claim_support: Capability.factual,
  factual_error: Capability.factual,
  critical_omission: Capability.factual,
  action_claim: Capability.factual,
  context: Capability.context,
  correct_abstention: Capability.abstention,
  false_abstention: Capability.abstention,
  policy: Capability.abstention,
  quality: Capability.quality,
};

const AMBIGUITY_METRICS: ReadonlySet<Metric> = new Set([
  Metric.intent,
  Metric.toolAccuracy,
  Metric.effect,
]);

const GOOD_TAPE = 'fita boa';
const NOT_MEASURED = 'não medido';
const PERCENT = 100;
const SEPARATOR = ' | ';

export interface Tally {
  passed: number;
  graded: number;
}

/** Passed/graded grades per capability; a capability with no grade is absent (not measured). */
export function capabilityRows(records: readonly FidelityRecord[]): Map<Capability, Tally> {
  const rows = new Map<Capability, Tally>();
  const add = (capability: Capability, passed: boolean) => {
    const tally = rows.get(capability) ?? { passed: 0, graded: 0 };
    rows.set(capability, { passed: tally.passed + Number(passed), graded: tally.graded + 1 });
  };
  for (const record of records) {
    const ambiguous = tagsOf(record.scenario).includes(Tag.ambiguity);
    for (const { metric, passed } of record.grades) {
      add(CAPABILITY_OF[metric], passed);
      if (ambiguous && AMBIGUITY_METRICS.has(metric)) add(Capability.ambiguity, passed);
    }
  }
  return rows;
}

/** One column per live model, plus the good tape; the worst tape fails on purpose, so it is out. */
function columns(records: readonly FidelityRecord[]): Map<string, FidelityRecord[]> {
  const groups = new Map<string, FidelityRecord[]>();
  for (const record of records) {
    if (record.source === RunSource.tapeWorst) continue;
    const key = record.source === RunSource.live ? record.run.model : GOOD_TAPE;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return groups;
}

const cell = (tally: Tally | undefined): string =>
  tally
    ? `${String(tally.passed)}/${String(tally.graded)} (${String(Math.round((tally.passed / tally.graded) * PERCENT))}%)`
    : NOT_MEASURED;

export function capabilityLines(records: readonly FidelityRecord[]): string[] {
  const groups = columns(records);
  if (!groups.size) return ['Confiabilidade por capacidade (H-173): não medido.'];
  const tables = [...groups].map(([name, mine]) => [name, capabilityRows(mine)] as const);
  return [
    `Confiabilidade por capacidade (H-173), grades aprovados/avaliados: capacidade${SEPARATOR}${tables.map(([name]) => name).join(SEPARATOR)}`,
    ...CAPABILITIES.map(
      (capability) =>
        `  ${CAPABILITY_TEXT[capability]}${SEPARATOR}${tables.map(([, rows]) => cell(rows.get(capability))).join(SEPARATOR)}`,
    ),
  ];
}
