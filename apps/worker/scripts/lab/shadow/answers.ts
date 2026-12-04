import * as z from 'zod';
import { Split, type Labeled } from './labels.ts';

// H-85 Jev shadow: what Jev answered for one labeled message (kept per split, resumable).

const choiceSchema = z.object({ choice: z.string(), confidence: z.number() }).nullable();

export const answerSchema = z.object({
  id: z.string(),
  split: z.enum(Split),
  intencao: choiceSchema,
  ato: choiceSchema,
  pede_humano: z.number().nullable(),
  pede_orientacao_clinica: z.number().nullable(),
  inputTokens: z.number(),
});
export type Answer = z.infer<typeof answerSchema>;

export interface Scored {
  label: Labeled;
  answer: Answer;
}

/** Labels joined with their answers (labels without an answer yet are left out). */
export function scoredOf(labels: readonly Labeled[], answers: readonly Answer[]): Scored[] {
  const byId = new Map(answers.map((answer) => [answer.id, answer]));
  return labels.flatMap((label) => {
    const answer = byId.get(label.id);
    return answer ? [{ label, answer }] : [];
  });
}
