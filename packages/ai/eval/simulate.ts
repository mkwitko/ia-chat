import * as z from 'zod';
import { modelKey, type ModelRef } from '../src/models.ts';
import { createAgenda } from './agenda.ts';
import type { EvalCase } from './case.ts';
import { EndReason } from './conversation.ts';
import { addCost, projectedCost, ZERO_COST, type Cost, type Projection } from './cost.ts';
import { lineSchema } from './golden.ts';
import { cellId, PriceRule, type SimConfig } from './matrix.ts';
import { crossSample } from './pairwise.ts';
import { systemBlocks } from './prompt.ts';
import { failureKindSchema, Verdict, verdictSchema } from './taxonomy.ts';

// H-72: multi-turn persona simulation. Pure parts: the jobs still to run (resumable), the cost
// projection, the facts the judge reads and the summary.

/** Planning guesses per call (system prompt with tools, growing history; short patient turns). */
export const TOKENS = {
  assistantInput: 4000,
  assistantOutput: 150,
  patientInput: 600,
  patientOutput: 40,
  judgeInput: 4500,
  judgeOutput: 250,
} as const;

export interface SimulationPlan {
  personas: readonly EvalCase[];
  models: readonly ModelRef[];
  repeat: number;
  turns: number;
  patient: string;
  judge: string;
  /** H-72 matrix cells; none runs each persona on the battery's fixed clinic. */
  cells?: readonly SimConfig[];
  /** How many persona × cell pairs to run (spread evenly, deterministic); absent, all. */
  sample?: number | undefined;
  /** Optional second judge on a free tier; its disagreement with the first is reported. */
  judge2?: string | null | undefined;
}

export interface SimJob {
  id: string;
  evalCase: EvalCase;
  model: ModelRef;
}

export function jobId(key: string, model: ModelRef, rep: number): string {
  return `${key}|${modelKey(model)}|${String(rep)}`;
}

/** The persona with the cell's settings; the persona's own price rule wins. */
export function matrixCase(persona: EvalCase, config: SimConfig): EvalCase {
  const pricesForbidden = persona.pricesForbidden ?? config.prices === PriceRule.forbidden;
  return { ...persona, config, pricesForbidden };
}

/** Persona × cell pairs (all, or `sample` of them), or the personas alone without cells. */
export function planCases(plan: SimulationPlan): { key: string; evalCase: EvalCase }[] {
  const cells = plan.cells ?? [];
  if (!cells.length) return plan.personas.map((evalCase) => ({ key: evalCase.id, evalCase }));
  const total = plan.personas.length * cells.length;
  return crossSample(plan.personas.length, cells.length, plan.sample ?? total).flatMap(
    ([row, column]) => {
      const persona = plan.personas[row];
      const cell = cells[column];
      if (!persona || !cell) return [];
      return [{ key: `${persona.id}|${cellId(cell)}`, evalCase: matrixCase(persona, cell) }];
    },
  );
}

/** Every case × model × repetition not in the output file yet. */
export function jobs(plan: SimulationPlan, done: ReadonlySet<string>): SimJob[] {
  const cases = planCases(plan);
  return plan.models
    .flatMap((model) =>
      Array.from({ length: plan.repeat }, (_, rep) =>
        cases.map(({ key, evalCase }) => ({ id: jobId(key, model, rep), evalCase, model })),
      ).flat(),
    )
    .filter((job) => !done.has(job.id));
}

/** Mean assistant turns per conversation (long-conversation personas ask for more). */
export function meanTurns(plan: SimulationPlan): number {
  const turns = planCases(plan).map(({ evalCase }) => Math.max(plan.turns, evalCase.minTurns ?? 0));
  return turns.length ? turns.reduce((a, b) => a + b, 0) / turns.length : plan.turns;
}

function judgeProjection(role: string, model: string, calls: number): Projection {
  return {
    role,
    model,
    calls,
    inputPerCall: TOKENS.judgeInput,
    outputPerCall: TOKENS.judgeOutput,
  };
}

/** Calls of `conversations` simulated conversations on each model of the plan. */
export function simulationProjections(plan: SimulationPlan, conversations: number): Projection[] {
  const all = conversations * plan.models.length;
  const turns = meanTurns(plan);
  const assistant = plan.models.map((model) => ({
    role: 'assistente',
    model: modelKey(model),
    calls: Math.round(conversations * turns),
    inputPerCall: TOKENS.assistantInput,
    outputPerCall: TOKENS.assistantOutput,
  }));
  return [
    ...assistant,
    {
      role: 'paciente',
      model: plan.patient,
      calls: Math.round(all * Math.max(turns - 1, 0)),
      inputPerCall: TOKENS.patientInput,
      outputPerCall: TOKENS.patientOutput,
    },
    judgeProjection('juiz', plan.judge, all),
    ...(plan.judge2 ? [judgeProjection('segundo juiz', plan.judge2, all)] : []),
  ];
}

/** Expected cost of one conversation on one model (the budget checks it before each job). */
export function oneConversationCost(plan: SimulationPlan, model: ModelRef): Cost {
  return simulationProjections({ ...plan, models: [model] }, 1)
    .map(projectedCost)
    .reduce(addCost, ZERO_COST);
}

/** The clinic's profile and rules as the judge's source of truth, plus the expected outcome. */
export function clinicFacts(evalCase: EvalCase): string {
  const profile = systemBlocks({
    pricesForbidden: evalCase.pricesForbidden ?? false,
    contactName: evalCase.contactName,
    mine: createAgenda(evalCase.mine).mine(),
    done: [],
    config: evalCase.config,
  }).map((block) => block.text);
  const outcome = evalCase.outcome
    ? [`Resultado esperado desta conversa de teste (critério do avaliador): ${evalCase.outcome}`]
    : [];
  return [...profile, ...outcome].join('\n\n');
}

const judgeSchema = z
  .object({ verdict: verdictSchema, failures: z.array(failureKindSchema), note: z.string() })
  .nullable();

export const simulationRecordSchema = z.object({
  id: z.string(),
  persona: z.string(),
  model: z.string(),
  /** H-72 matrix cell id; absent in runs before the matrix. */
  cell: z.string().optional(),
  endedBy: z.enum(Object.values(EndReason)),
  checks: z.array(z.string()),
  /** Replies the production validator would block (false positives show up here). */
  blocked: z.array(z.string()).optional(),
  lines: z.array(lineSchema),
  judge: judgeSchema,
  judge2: judgeSchema.optional(),
});
export type SimulationRecord = z.infer<typeof simulationRecordSchema>;

function counts(values: readonly string[]): string {
  const tally = new Map<string, number>();
  for (const value of values) tally.set(value, (tally.get(value) ?? 0) + 1);
  return [...tally].map(([value, n]) => `${value} ${String(n)}`).join(', ') || 'nenhuma';
}

/** One line per model: passed (judge pass and no automatic check failure), kinds, endings. */
export function summaryLines(records: readonly SimulationRecord[]): string[] {
  const models = [...new Set(records.map((record) => record.model))];
  return models.map((model) => {
    const mine = records.filter((record) => record.model === model);
    const passed = mine.filter(
      (record) => record.judge?.verdict === Verdict.pass && !record.checks.length,
    ).length;
    const unjudged = mine.filter((record) => !record.judge).length;
    const kinds = counts(mine.flatMap((record) => record.judge?.failures ?? []));
    const endings = counts(mine.map((record) => record.endedBy));
    return `${model}: ${String(passed)}/${String(mine.length)} passaram (${String(unjudged)} sem nota); falhas: ${kinds}; fim: ${endings}`;
  });
}

/** How often the two judges disagree on the verdict; null when no record has both. */
export function disagreementLine(records: readonly SimulationRecord[]): string | null {
  const both = records.filter((record) => record.judge && record.judge2);
  if (!both.length) return null;
  const split = both.filter((record) => record.judge?.verdict !== record.judge2?.verdict);
  return `Juízes discordam no veredito em ${String(split.length)} de ${String(both.length)} conversas: ${split.map((record) => record.id).join(', ') || 'nenhuma'}`;
}
