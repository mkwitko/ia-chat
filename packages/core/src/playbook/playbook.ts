import * as z from 'zod';

// H-77: the owner's "Roteiro de atendimento". Ordered short steps the assistant follows as
// guidance, always below the platform rules (packages/ai `playbookBlock`).

export const PLAYBOOK_MAX_STEPS = 8;
export const PLAYBOOK_MAX_STEP_CHARS = 160;

export const playbookStepSchema = z
  .object({
    text: z.string().trim().min(1).max(PLAYBOOK_MAX_STEP_CHARS),
    enabled: z.boolean(),
  })
  .strict();
export const playbookStepsSchema = z.array(playbookStepSchema).max(PLAYBOOK_MAX_STEPS);
export type PlaybookStep = z.infer<typeof playbookStepSchema>;

/** The stored value, or no steps when it is broken: a bad row never reaches the prompt. */
export function parsePlaybook(value: unknown): PlaybookStep[] {
  const parsed = playbookStepsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** The steps the owner left on, in order. */
export function activeSteps(steps: readonly PlaybookStep[]): string[] {
  return steps.filter((step) => step.enabled).map((step) => step.text);
}
