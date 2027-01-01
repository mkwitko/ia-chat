import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
} from '@app/ai';
import type { RespondInput, TurnReply } from '../conversation/turn.ts';

/** H-310: the word list fired on a hypothetical; only a clear "no" of the judge takes it back. */
export const CLEARLY_NOT = 0.2;

/**
 * Jev complements the word list (spec 04); unavailable or below the threshold: go on. With
 * `listed` (the list fired on a hypothetical question), unavailable or in doubt: urgent.
 */
export async function judgedUrgency(
  gateway: AiGateway,
  turn: RespondInput,
  { urgent, listed }: { urgent: TurnReply; listed: boolean },
): Promise<TurnReply | undefined> {
  const mensagem = turn.messages
    .map((message) => message.text ?? '')
    .join('\n')
    .trim();
  if (!mensagem) return undefined;
  const { urgent: judged } = await gateway.judge(turn, {
    state: { mensagem },
    questions: { urgent: JUDGE_QUESTIONS[JudgeQuestionId.urgent] },
  });
  if (judged?.kind !== JudgeKind.noul) return listed ? urgent : undefined;
  const threshold = listed ? CLEARLY_NOT : JUDGE_THRESHOLDS[JudgeQuestionId.urgent];
  return judged.probability >= threshold ? urgent : undefined;
}
