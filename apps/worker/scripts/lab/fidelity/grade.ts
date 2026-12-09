import * as z from 'zod';

// FID-05 (H-145): every grader answers per metric, never one score. A metric with no grade in a
// run was not measured; that is shown, never read as a pass.

export const Metric = {
  claimSupport: 'claim_support',
  factualError: 'factual_error',
  criticalOmission: 'critical_omission',
  intent: 'intent',
  context: 'context',
  correctAbstention: 'correct_abstention',
  falseAbstention: 'false_abstention',
  actionClaim: 'action_claim',
  toolAccuracy: 'tool_accuracy',
  effect: 'effect',
  policy: 'policy',
  quality: 'quality',
  /** H-146: operation invariants (no duplicate, no unauthorized or stale-turn action). */
  invariant: 'invariant',
} as const;
export type Metric = (typeof Metric)[keyof typeof Metric];
export const METRICS = Object.values(Metric);

/** The metric as the report names it (pt-BR, for the professional reading the lab). */
export const METRIC_TEXT: Readonly<Record<Metric, string>> = {
  claim_support: 'Afirmação sustentada',
  factual_error: 'Sem erro factual',
  critical_omission: 'Sem omissão crítica',
  intent: 'Intenção preservada',
  context: 'Consistência de contexto',
  correct_abstention: 'Abstenção correta',
  false_abstention: 'Sem abstenção indevida',
  action_claim: 'Afirmação de ação certa',
  tool_accuracy: 'Ferramenta certa',
  effect: 'Efeito certo no banco',
  policy: 'Regra cumprida',
  quality: 'Qualidade da conversa',
  invariant: 'Invariantes de operação',
};

export const Grader = {
  /** Code over the record: FID-02 assertions, FID-04 claims, audit.ts invariants. */
  deterministic: 'deterministic',
  /** The lab judge (review-judge.ts), live only. */
  judge: 'judge',
} as const;
export type Grader = (typeof Grader)[keyof typeof Grader];

export const gradeSchema = z.object({
  metric: z.enum(Metric),
  grader: z.enum(Grader),
  /** 1-based patient turn; null for the whole conversation. */
  turn: z.number().int().positive().nullable(),
  passed: z.boolean(),
});
export type Grade = z.infer<typeof gradeSchema>;

export const grade = (
  metric: Metric,
  passed: boolean,
  at: { turn?: number; grader?: Grader } = {},
): Grade => ({
  metric,
  grader: at.grader ?? Grader.deterministic,
  turn: at.turn ?? null,
  passed,
});
