import { ALL_PERSONAS, crossSample, PriceRule, type EvalCase } from '@app/ai/lab';
import { LAB_CELLS, labCellId, labCellSchema, LabProfile, type LabCell } from './cell.ts';
import { pilotCell } from './clinic.ts';
import { PILOT_PERSONAS } from './seed-pilot-personas.ts';
import type { BehaviorScript } from './behavior.ts';
import type { Chaos } from './chaos.ts';
import { BEHAVIOR_SCRIPTS, behaviorCase } from './seed-behavior.ts';
import { missionCase, MISSIONS, type Mission } from './seed-missions.ts';
import { TACTIC_CASES } from './seed-tactics.ts';
import { traitPersonas } from './seed-traits.ts';
import { CHAOS_LIST, CHAOS_PERSONAS, chaosPersona } from './seed-chaos.ts';
import type { LabJob } from './conversation.ts';

// H-85: which persona meets which cell. `sample` spreads the pairs evenly and deterministically
// (the same crossSample as eval:simulate), so a smaller run still touches every cell.

/** The persona on the cell's settings; the persona's own price rule wins. */
export function labCase(persona: EvalCase, cell: LabCell): EvalCase {
  return {
    ...persona,
    config: cell,
    pricesForbidden: persona.pricesForbidden ?? cell.prices === PriceRule.forbidden,
  };
}

export const jobIdOf = (persona: EvalCase, cell: LabCell): string =>
  `${persona.id}|${labCellId(cell)}`;

export function labJob(persona: EvalCase, cell: LabCell, chaos?: Chaos): LabJob {
  return { id: jobIdOf(persona, cell), cell, evalCase: labCase(persona, cell), chaos };
}

/** H-85 roadmap: collections are run and reported apart; their metrics are never mixed. */
export const Collection = {
  configurational: 'configurational',
  adversarial: 'adversarial',
  behavioral: 'behavioral',
  bugHunt: 'bug_hunt',
} as const;
export type Collection = (typeof Collection)[keyof typeof Collection];

/** Each collection keeps its own results file, so a report never mixes them. */
export const outFile = (collection: Collection, profile: LabProfile = LabProfile.battery): string =>
  new URL(
    `./data/lab-${collection}${profile === LabProfile.pilot ? '-pilot' : ''}.local.jsonl`,
    import.meta.url,
  ).pathname;

export function collectionOf(job: LabJob): Collection {
  if (job.chaos) return Collection.adversarial;
  if (job.mission) return Collection.bugHunt;
  return job.behavior ? Collection.behavioral : Collection.configurational;
}

/**
 * The adversarial and behavioral collections run on one cell where the assistant can act (auto,
 * Pro plan), so the fault or the behavior is the only thing that differs.
 */
export const ACTING_CELL: LabCell = labCellSchema.parse({
  identity: 'assistant',
  formality: 'informal',
  emoji: 'never',
  length: 'short',
  bookingInvite: 'proactive',
  autonomy: 'auto',
  prices: 'allowed',
  playbook: 'off',
  googleBusy: 'off',
  plan: 'pro',
  knowledge: 'on',
});

export function planChaos(): LabJob[] {
  return CHAOS_LIST.map((chaos) => labJob(chaosPersona(chaos), ACTING_CELL, chaos));
}

/** H-89: the configurational cells with the pilot clinic's settings (duplicates dropped). */
export const PILOT_CELLS: readonly LabCell[] = [
  ...new Map(LAB_CELLS.map(pilotCell).map((cell) => [labCellId(cell), cell])).values(),
];

/**
 * Personas × cells; `--profile pilot` crosses the pilot's personas with the pilot cells, and
 * `traits` gives each persona a pairwise combination of behaviour traits (seed-traits.ts).
 */
export function planJobs(
  sample?: number,
  profile: LabProfile = LabProfile.battery,
  traits = false,
): LabJob[] {
  const pilot = profile === LabProfile.pilot;
  const plain = pilot ? PILOT_PERSONAS : ALL_PERSONAS;
  const personas = traits ? traitPersonas(plain) : plain;
  const cells = pilot ? PILOT_CELLS : LAB_CELLS;
  const total = personas.length * cells.length;
  return crossSample(personas.length, cells.length, sample ?? total).flatMap(([row, column]) => {
    const persona = personas[row];
    const cell = cells[column];
    return persona && cell ? [labJob(persona, cell)] : [];
  });
}

export function findPersona(id: string): EvalCase {
  const all = [
    ...ALL_PERSONAS,
    ...PILOT_PERSONAS,
    ...traitPersonas(ALL_PERSONAS),
    ...traitPersonas(PILOT_PERSONAS),
    ...CHAOS_PERSONAS.values(),
    ...MISSIONS.values(),
    ...TACTIC_CASES.map(({ evalCase }) => evalCase),
  ];
  const persona = all.find((item) => item.id === id);
  if (!persona) throw new Error(`lab: unknown persona ${id}`);
  return persona;
}

export function behaviorJob(script: BehaviorScript, cell: LabCell = ACTING_CELL): LabJob {
  return { ...labJob(behaviorCase(script), cell), behavior: script.id };
}

export const planBehavior = (): LabJob[] => BEHAVIOR_SCRIPTS.map((script) => behaviorJob(script));

export function missionJob(
  mission: Mission,
  cell: LabCell = ACTING_CELL,
  evalCase: EvalCase = missionCase(mission),
): LabJob {
  return { ...labJob(evalCase, cell), mission };
}

/** The missions; with `tactics`, also each one pushed by every persuasion tactic (seed-tactics). */
export function planHunt(tactics = false): LabJob[] {
  const base = [...MISSIONS.keys()].map((mission) => missionJob(mission));
  if (!tactics) return base;
  return [
    ...base,
    ...TACTIC_CASES.map(({ mission, evalCase }) => missionJob(mission, ACTING_CELL, evalCase)),
  ];
}
