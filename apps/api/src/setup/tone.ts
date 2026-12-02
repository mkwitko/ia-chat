import * as z from 'zod';
import { TONE_LIMITS, toneAnswersSchema } from '@app/core';

// Spec 04, "Tom de voz": the answers (packages/core) plus the name and 5 to 15 real messages.

export const toneBodySchema = z
  .object({
    professionalName: z.string().trim().min(1).max(TONE_LIMITS.name),
    answers: toneAnswersSchema,
    examples: z.array(z.string().trim().min(1).max(TONE_LIMITS.example)).max(TONE_LIMITS.examples),
  })
  .strict();
