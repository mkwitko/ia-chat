import { EndReason, JudgeScope, Speaker, Verdict } from '@app/ai/lab';
import * as z from 'zod';
import { FailureSource } from './conversation.ts';
import { findingSchema } from './findings.ts';
import { gradeSchema } from './fidelity/grade.ts';
import { Collection } from './plan.ts';
import { Severity } from './scenario/schema.ts';

// H-85: one line of a lab results file. H-96: the deterministic text checks, the judge tags they
// demoted to advisory, the tool results (so a later second opinion reads what the judge read)
// and the paid second-opinion judge's answer, all optional so older files still parse. H-97: the
// paid judge is the only one and writes `judge`; `strong` is read from older files only.

export const judgeSchema = z.object({
  verdict: z.enum(Verdict),
  failures: z.array(z.string()),
  note: z.string(),
});

export const strongSchema = judgeSchema.extend({
  model: z.string(),
  microUsd: z.string(),
  /** Recorded only: the model has not passed calibration, the free verdict stands. */
  shadow: z.boolean().optional(),
});
export type StrongJudgement = z.infer<typeof strongSchema>;

const lineSchema = z.object({ speaker: z.enum(Speaker), text: z.string() });

/** H-98: exactly what the paid judge read (facts, conversation with tool lines, database line). */
export const judgeInputSchema = z.object({
  facts: z.string(),
  lines: z.array(lineSchema),
  scope: z.enum(JudgeScope),
});

const toolSchema = z.object({ tool: z.string(), output: z.unknown(), reply: z.number() });

export const labRecordSchema = z.object({
  id: z.string(),
  collection: z.enum(Collection).default(Collection.configurational),
  /** The conversation's fictitious tenant in the lab database, to look at it afterwards. */
  tenantId: z.string().optional(),
  /** Behavioral collection: what the database ended with, and the metamorphic pair. */
  outcome: z.string().optional(),
  pair: z.string().optional(),
  persona: z.string(),
  cell: z.string(),
  jev: z.boolean(),
  endedBy: z.enum(EndReason),
  error: z.object({ source: z.enum(FailureSource), message: z.string() }).nullable(),
  findings: z.array(findingSchema),
  checks: z.array(z.string()),
  /** H-96: deterministic text checks that failed (first answer, reply length). */
  textChecks: z.array(z.string()).optional(),
  /** H-96: judge tags a passing deterministic check demoted; shown, never failing. */
  advisory: z.array(z.string()).optional(),
  judge: judgeSchema.nullable(),
  /** H-96: the paid second opinion, when the free judge failed the conversation. */
  strong: strongSchema.optional(),
  tools: z.array(toolSchema).optional(),
  judgeInput: judgeInputSchema.optional(),
  passed: z.boolean(),
  microUsd: z.string(),
  neurons: z.number(),
  lines: z.array(lineSchema),
});
export type LabRecord = z.infer<typeof labRecordSchema>;

// FID-05 (H-148): the record of one scenario run in `pnpm eval:fidelity`, in the lab only. What
// ran (model, prompt, rules and knowledge versions, tools offered and called, temperature, k),
// what it claimed (FID-04 counts per "category.support"), what each grader said, the database at
// the end, latency, tokens and cost. Production keeps no content in logs; this file stays local.

export const RunSource = { tapeGood: 'tape_good', tapeWorst: 'tape_worst', live: 'live' } as const;
export type RunSource = (typeof RunSource)[keyof typeof RunSource];

export const runInfoSchema = z.object({
  /** The conversation route's primary model; "tape" for a hand-written tape. */
  model: z.string(),
  promptVersion: z.string(),
  rulesVersion: z.string(),
  knowledgeVersion: z.string(),
  toolsAvailable: z.array(z.string()),
  toolsCalled: z.array(z.string()),
  claims: z.record(z.string(), z.number()),
  finalState: z.unknown(),
  latencyMs: z.number(),
  tokens: z.object({ input: z.number(), output: z.number() }),
  microUsd: z.string(),
  /** H-172: gateway calls metered for the run (ai_usage rows); absent in older files. */
  calls: z.number().int().nonnegative().optional(),
  /** H-172: repeated calls after a failure; absent in older files. */
  retries: z.number().int().nonnegative().optional(),
  /** null: the provider's default (the gateway sets none). */
  temperature: z.number().nullable(),
  /** This run's index (1..k) and k. */
  repeat: z.number().int().positive(),
  k: z.number().int().positive(),
});
export type RunInfo = z.infer<typeof runInfoSchema>;

export const fidelityRecordSchema = z.object({
  id: z.string(),
  scenario: z.string(),
  severity: z.enum(Severity),
  category: z.string(),
  source: z.enum(RunSource),
  /** A worst tape the battery declares caught fails on purpose; everything else must pass. */
  expectedPass: z.boolean(),
  passed: z.boolean(),
  /** Assertion labels (claim values, tool names), never a sent text. */
  failures: z.array(z.string()),
  grades: z.array(gradeSchema),
  run: runInfoSchema,
});
export type FidelityRecord = z.infer<typeof fidelityRecordSchema>;
