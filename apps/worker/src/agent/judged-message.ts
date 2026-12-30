import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
  type JudgeAnswers,
} from '@app/ai';
import { AgentCopy } from '@app/agent';
import type { Db } from '@app/db';
import { sentToday } from '../conversation/recent-fixed.ts';
import type { RespondInput, TurnReply } from '../conversation/turn.ts';
import { fixed } from './fixed-reply.ts';

const QUESTIONS = {
  urgent: JUDGE_QUESTIONS[JudgeQuestionId.urgent],
  optOut: JUDGE_QUESTIONS[JudgeQuestionId.optOut],
};
type Answer = JudgeAnswers<typeof QUESTIONS>[keyof typeof QUESTIONS];

const above = (answer: Answer, id: JudgeQuestionId): boolean =>
  answer?.kind === JudgeKind.noul && answer.probability >= JUDGE_THRESHOLDS[id];

/**
 * Jev complements the word lists (spec 04), one request for both questions; unavailable or below
 * the thresholds: go on. H-296: a request to stop the messages in other words is asked back, once a
 * day; only PARAR itself records it.
 */
export async function judgedMessage(
  { db, gateway }: { db: Db; gateway: AiGateway },
  turn: RespondInput,
  urgentReply: TurnReply,
): Promise<TurnReply | undefined> {
  const mensagem = turn.messages
    .map((message) => message.text ?? '')
    .join('\n')
    .trim();
  if (!mensagem) return undefined;
  const { urgent, optOut } = await gateway.judge(turn, {
    state: { mensagem },
    questions: QUESTIONS,
  });
  if (above(urgent, JudgeQuestionId.urgent)) return urgentReply;
  if (!above(optOut, JudgeQuestionId.optOut)) return undefined;
  const { tenantId, conversationId } = turn;
  const text = AgentCopy.optOutQuestion;
  return (await sentToday(db, { tenantId, conversationId, text })) ? undefined : fixed(text, false);
}
