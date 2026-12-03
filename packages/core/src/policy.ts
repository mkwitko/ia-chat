import * as z from 'zod';

/** What the segment's conversations may touch (spec 11): `health` turns the clinical limits on. */
export const Sensitivity = { none: 'none', health: 'health' } as const;
export type Sensitivity = (typeof Sensitivity)[keyof typeof Sensitivity];

/** A tenant with no policy row keeps the strictest behavior: health, "paciente". */
export const DEFAULT_VOCABULARY = 'paciente';

/** Template policy (spec 11, "Modelo de template"), stored as JSON per template key. */
export const specialtyPolicySchema = z.object({
  pricesForbidden: z.boolean().default(false),
  urgencyTerms: z.array(z.string()).default([]),
  forbiddenTerms: z.array(z.string()).default([]),
  sensitivity: z.enum(Sensitivity).default(Sensitivity.health),
  /** What to call who is served ("cliente", "paciente", "aluno"). */
  vocabulary: z.string().default(DEFAULT_VOCABULARY),
  /** Suggested return/reminder intervals in days; empty = off until the owner turns it on. */
  followUps: z.array(z.number().int().positive()).default([]),
  /** Renames of the fixed funnel stages (system stage -> label). */
  funnelStages: z.record(z.string(), z.string()).default({}),
});

export type SpecialtyPolicy = z.infer<typeof specialtyPolicySchema>;

export function parsePolicy(rules: unknown): SpecialtyPolicy {
  return specialtyPolicySchema.parse(rules ?? {});
}

const unique = (items: readonly string[]) => [...new Set(items)];

/**
 * The main area's policy with the other areas' safety rules added (H-68): urgency and forbidden
 * terms of every area, and the clinical limits if any area is a health one. Vocabulary, follow-ups
 * and funnel names stay the main area's.
 */
export function mergePolicies(
  main: SpecialtyPolicy,
  others: readonly SpecialtyPolicy[],
): SpecialtyPolicy {
  const all = [main, ...others];
  return {
    ...main,
    urgencyTerms: unique(all.flatMap((policy) => policy.urgencyTerms)),
    forbiddenTerms: unique(all.flatMap((policy) => policy.forbiddenTerms)),
    sensitivity: all.some((policy) => policy.sensitivity === Sensitivity.health)
      ? Sensitivity.health
      : main.sensitivity,
  };
}
