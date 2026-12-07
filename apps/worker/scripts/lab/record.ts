import { EndReason, JudgeScope, Speaker, Verdict } from '@app/ai/lab';
import * as z from 'zod';
import { FailureSource } from './conversation.ts';
import { findingSchema } from './findings.ts';
import { Collection } from './plan.ts';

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
