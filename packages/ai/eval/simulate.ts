import * as z from 'zod';
import { modelKey, type ModelRef } from '../src/models.ts';
import { createAgenda } from './agenda.ts';
import type { EvalCase } from './case.ts';
import { EndReason } from './conversation.ts';
import { addCost, projectedCost, ZERO_COST, type Cost, type Projection } from './cost.ts';
import { lineSchema } from './golden.ts';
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
}

export interface SimJob {
  id: string;
  evalCase: EvalCase;
  model: ModelRef;
}

export function jobId(persona: string, model: ModelRef, rep: number): string {
  return `${persona}|${modelKey(model)}|${String(rep)}`;
}

/** Every persona × model × repetition not in the output file yet. */
export function jobs(plan: SimulationPlan, done: ReadonlySet<string>): SimJob[] {
  return plan.models
    .flatMap((model) =>
      Array.from({ length: plan.repeat }, (_, rep) =>
        plan.personas.map((evalCase) => ({ id: jobId(evalCase.id, model, rep), evalCase, model })),
      ).flat(),
    )
    .filter((job) => !done.has(job.id));
}

/** Calls of `conversations` simulated conversations on each model of the plan. */
export function simulationProjections(plan: SimulationPlan, conversations: number): Projection[] {
  const all = conversations * plan.models.length;
  const assistant = plan.models.map((model) => ({
    role: 'assistente',
    model: modelKey(model),
    calls: conversations * plan.turns,
    inputPerCall: TOKENS.assistantInput,
    outputPerCall: TOKENS.assistantOutput,
  }));
  return [
    ...assistant,
    {
      role: 'paciente',
      model: plan.patient,
      calls: all * Math.max(plan.turns - 1, 0),
      inputPerCall: TOKENS.patientInput,
      outputPerCall: TOKENS.patientOutput,
    },
    {
      role: 'juiz',
      model: plan.judge,
      calls: all,
      inputPerCall: TOKENS.judgeInput,
      outputPerCall: TOKENS.judgeOutput,
    },
  ];
}

/** Expected cost of one conversation on one model (the budget checks it before each job). */
export function oneConversationCost(plan: SimulationPlan, model: ModelRef): Cost {
  return simulationProjections({ ...plan, models: [model] }, 1)
    .map(projectedCost)
    .reduce(addCost, ZERO_COST);
}

/** The clinic's profile and rules as the judge's source of truth. */
export function clinicFacts(evalCase: EvalCase): string {
  return systemBlocks({
    pricesForbidden: evalCase.pricesForbidden ?? false,
    contactName: evalCase.contactName,
    mine: createAgenda(evalCase.mine).mine(),
    done: [],
  })
    .map((block) => block.text)
    .join('\n\n');
}

export const simulationRecordSchema = z.object({
  id: z.string(),
  persona: z.string(),
  model: z.string(),
  endedBy: z.enum(Object.values(EndReason)),
  checks: z.array(z.string()),
  lines: z.array(lineSchema),
  judge: z
    .object({ verdict: verdictSchema, failures: z.array(failureKindSchema), note: z.string() })
    .nullable(),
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
