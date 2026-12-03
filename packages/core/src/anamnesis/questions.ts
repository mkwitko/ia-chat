import * as z from 'zod';

// H-81 (owner decision, 03/12/2026): the professional's anamnesis questionnaire. The questions are
// the professional's text (no health data); the answers are health data (LGPD art. 11) and only
// ever leave this module as the sheet the API encrypts.

export const ANAMNESIS_MAX_QUESTIONS = 12;
export const ANAMNESIS_MAX_QUESTION_CHARS = 160;
export const ANAMNESIS_MAX_OPTIONS = 6;
export const ANAMNESIS_MAX_OPTION_CHARS = 40;
export const ANAMNESIS_MAX_ANSWER_CHARS = 500;
/** Days the link works. */
export const ANAMNESIS_LINK_TTL_DAYS = 7;
/** Answers are erased this long after they arrive, like the exam summary (H-53, H-34). */
export const ANAMNESIS_RETENTION_DAYS = 90;

export const AnamnesisKind = {
  text: 'text',
  yesNo: 'yes_no',
  choice: 'choice',
} as const;
export type AnamnesisKind = (typeof AnamnesisKind)[keyof typeof AnamnesisKind];

/** The only answers of a yes/no question. */
export const YES_NO = ['Sim', 'Não'] as const;

const NEEDS_OPTIONS = 'single choice needs 2 to 6 options';
const MIN_OPTIONS = 2;

export const anamnesisQuestionSchema = z
  .object({
    text: z.string().trim().min(1).max(ANAMNESIS_MAX_QUESTION_CHARS),
    kind: z.enum(AnamnesisKind),
    options: z
      .array(z.string().trim().min(1).max(ANAMNESIS_MAX_OPTION_CHARS))
      .max(ANAMNESIS_MAX_OPTIONS),
    enabled: z.boolean(),
  })
  .strict()
  .refine(
    (question) => question.kind !== AnamnesisKind.choice || question.options.length >= MIN_OPTIONS,
    { message: NEEDS_OPTIONS },
  );
export const anamnesisQuestionsSchema = z
  .array(anamnesisQuestionSchema)
  .max(ANAMNESIS_MAX_QUESTIONS);
export type AnamnesisQuestion = z.infer<typeof anamnesisQuestionSchema>;

/** The stored value, or no questions when it is broken. */
export function parseQuestions(value: unknown): AnamnesisQuestion[] {
  const parsed = anamnesisQuestionsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** The questions the professional left on, in order: what a new link asks. */
export function activeQuestions(questions: readonly AnamnesisQuestion[]): AnamnesisQuestion[] {
  return questions.filter((question) => question.enabled);
}

export interface AnswerLine {
  question: string;
  answer: string;
}

/** What one answer may be: null is "pulei". */
export const answersSchema = z.array(
  z.string().trim().min(1).max(ANAMNESIS_MAX_ANSWER_CHARS).nullable(),
);

function fits(question: AnamnesisQuestion, answer: string): boolean {
  switch (question.kind) {
    case AnamnesisKind.text:
      return true;
    case AnamnesisKind.yesNo:
      return (YES_NO as readonly string[]).includes(answer);
    case AnamnesisKind.choice:
      return question.options.includes(answer);
    default: {
      const never: never = question.kind;
      return never;
    }
  }
}

/**
 * Pairs each answer with its question, skipped ones dropped. Null when the count differs or a
 * yes/no or choice answer is not one of its options. An empty sheet = the client skipped all.
 */
export function answerSheet(
  questions: readonly AnamnesisQuestion[],
  answers: readonly (string | null)[],
): AnswerLine[] | null {
  if (answers.length !== questions.length) return null;
  const lines: AnswerLine[] = [];
  for (const [index, question] of questions.entries()) {
    const answer = answers[index];
    if (answer === null || answer === undefined) continue;
    if (!fits(question, answer)) return null;
    lines.push({ question: question.text, answer });
  }
  return lines;
}

export const answerLinesSchema = z.array(z.object({ question: z.string(), answer: z.string() }));
