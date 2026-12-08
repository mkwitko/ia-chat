import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
} from '@app/ai';
import type { RespondInput, TurnReply } from '../conversation/turn.ts';

/** Jev complements the word list (spec 04); unavailable or below the threshold: go on. */
export async function judgedUrgency(
  gateway: AiGateway,
  turn: RespondInput,
  urgent: TurnReply,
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
  const isUrgent =
    judged?.kind === JudgeKind.noul &&
    judged.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.urgent];
  return isUrgent ? urgent : undefined;
}
