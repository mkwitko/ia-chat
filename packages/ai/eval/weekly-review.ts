import { anonymize, Placeholder } from '@app/core';
import { workersAiChat, workersAiEnvSchema, type Chat } from './chat.ts';
import { callCost, DEFAULT_JUDGE } from './cost.ts';
import { Verdict, type FailureKind } from './taxonomy.ts';
import { Speaker, type Line } from './transcript.ts';
import { judgeLines, JudgeScope, type JudgeExample } from './verdict-judge.ts';

// H-79: the weekly quality review. The same judge as the calibration grades real conversations
// of the past week, on Cloudflare Workers AI, under hard caps per tenant per week. What is kept is
// pass/fail, the failure kinds and the Neurons: never the text nor the judge's note.

export const QUALITY_JUDGE_MODEL = DEFAULT_JUDGE;

/**
 * Hard caps per tenant per week (spec 07, "Avaliação semanal"). A review starts only while the
 * Neurons spent plus `neuronsPerReview` (the worst case of one conversation cut to
 * `messagesPerConversation` × `charsPerMessage`) fit in `neuronsPerWeek`.
 */
export const QUALITY_REVIEW_LIMITS = {
  conversationsPerWeek: 20,
  neuronsPerWeek: 3_000,
  neuronsPerReview: 150,
  messagesPerConversation: 30,
  charsPerMessage: 500,
} as const;

export const ReviewAuthor = {
  patient: 'patient',
  ai: 'ai',
  human: 'human',
  system: 'system',
} as const;
export type ReviewAuthor = (typeof ReviewAuthor)[keyof typeof ReviewAuthor];

export interface ReviewMessage {
  author: ReviewAuthor;
  text: string;
}

// Prices and times are the clinic's facts (as in the golden set): kept so the judge can check them.
const KEEP = [Placeholder.money, Placeholder.time];

/** The last messages as judge lines, cut and anonymized in code; system notices are left out. */
export function reviewLines(messages: readonly ReviewMessage[], names: readonly string[]): Line[] {
  const { messagesPerConversation, charsPerMessage } = QUALITY_REVIEW_LIMITS;
  return messages
    .filter((message) => message.author !== ReviewAuthor.system)
    .slice(-messagesPerConversation)
    .map((message) => ({
      speaker: message.author === ReviewAuthor.patient ? Speaker.patient : Speaker.clinic,
      text: anonymize(message.text.slice(0, charsPerMessage), names, KEEP),
    }));
}

export interface ReviewResult {
  passed: boolean;
  failures: FailureKind[];
  neurons: number;
}

/** One conversation graded; the Neurons of every attempt are counted. */
export async function reviewConversation(
  chat: Chat,
  input: { facts: string; lines: readonly Line[] },
  examples: readonly JudgeExample[] = [],
): Promise<ReviewResult> {
  let neurons = 0;
  const metered: Chat = async (request) => {
    const answer = await chat(request);
    neurons += callCost(QUALITY_JUDGE_MODEL, answer.usage).neurons;
    return answer;
  };
  const output = await judgeLines(metered, { ...input, scope: JudgeScope.conversation }, examples);
  return { passed: output.verdict === Verdict.pass, failures: output.failures, neurons };
}

/** The Workers AI judge, or null without its credentials (the job then does nothing). */
export function qualityJudge(env: NodeJS.ProcessEnv, fetcher = fetch): Chat | null {
  const parsed = workersAiEnvSchema.safeParse(env);
  return parsed.success ? workersAiChat(parsed.data, QUALITY_JUDGE_MODEL, fetcher) : null;
}

/** Whether one more review fits in the week's caps. */
export function reviewFits(spent: { reviews: number; neurons: number }): boolean {
  const { conversationsPerWeek, neuronsPerWeek, neuronsPerReview } = QUALITY_REVIEW_LIMITS;
  return spent.reviews < conversationsPerWeek && spent.neurons + neuronsPerReview <= neuronsPerWeek;
}
