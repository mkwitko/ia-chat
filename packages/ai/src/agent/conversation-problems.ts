import { JUDGE_QUESTIONS, JUDGE_THRESHOLDS, JudgeQuestionId } from './judgments.ts';
import { JudgeKind, type JudgeAnswer, type JudgeQuestion } from '../judge.ts';

// H-299: the daily score of every conversation. Jev answers four yes or no questions about the
// whole conversation; the score is counted in code, so it can always be explained.

export const ConversationProblem = {
  ignored: 'ignored',
  repeated: 'repeated',
  misunderstood: 'misunderstood',
  upset: 'upset',
} as const;
export type ConversationProblem = (typeof ConversationProblem)[keyof typeof ConversationProblem];

export const PROBLEM_QUESTION: Readonly<Record<ConversationProblem, JudgeQuestionId>> = {
  [ConversationProblem.ignored]: JudgeQuestionId.talkIgnored,
  [ConversationProblem.repeated]: JudgeQuestionId.talkRepeated,
  [ConversationProblem.misunderstood]: JudgeQuestionId.talkMisunderstood,
  [ConversationProblem.upset]: JudgeQuestionId.talkUpset,
};

export const PROBLEM_QUESTIONS = {
  ignored: JUDGE_QUESTIONS[JudgeQuestionId.talkIgnored],
  repeated: JUDGE_QUESTIONS[JudgeQuestionId.talkRepeated],
  misunderstood: JUDGE_QUESTIONS[JudgeQuestionId.talkMisunderstood],
  upset: JUDGE_QUESTIONS[JudgeQuestionId.talkUpset],
};

export const TOP_SCORE = 10;
const COST: Readonly<Record<ConversationProblem, number>> = {
  [ConversationProblem.ignored]: 3,
  [ConversationProblem.repeated]: 1,
  [ConversationProblem.misunderstood]: 2,
  [ConversationProblem.upset]: 4,
};

/** null when Jev did not answer every question: no score is better than a wrong one. */
export function problemsOf(
  answers: Readonly<Record<ConversationProblem, JudgeAnswer<JudgeQuestion> | null>>,
): ConversationProblem[] | null {
  const found: ConversationProblem[] = [];
  for (const problem of Object.values(ConversationProblem)) {
    const answer = answers[problem];
    if (answer?.kind !== JudgeKind.noul) return null;
    if (answer.probability >= JUDGE_THRESHOLDS[PROBLEM_QUESTION[problem]]) found.push(problem);
  }
  return found;
}

/** 10 with no problem, 0 with all four. */
export const scoreOf = (problems: readonly ConversationProblem[]): number =>
  problems.reduce((left, problem) => left - COST[problem], TOP_SCORE);
