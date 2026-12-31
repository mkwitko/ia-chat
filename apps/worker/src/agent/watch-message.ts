import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
  type JudgeAnswers,
} from '@app/ai';
import { AgentCopy } from '@app/agent';
import { Autonomy, HandoffReason, upsetNotedSince, type Db } from '@app/db';
import { DeliveryMode, type RespondInput, type TurnReply } from '../conversation/turn.ts';
import type { AgentInput } from './context.ts';

// H-299: what the message shows besides its request. Someone irritated is answered as always and
// the professional is told; someone who asks for a person gets one.

const QUESTIONS = {
  wantsHuman: JUDGE_QUESTIONS[JudgeQuestionId.wantsHuman],
  upset: JUDGE_QUESTIONS[JudgeQuestionId.frustration],
};
type Answer = JudgeAnswers<typeof QUESTIONS>[keyof typeof QUESTIONS];

export interface Watched {
  wantsHuman: boolean;
  upset: boolean;
}
const NOTHING: Watched = { wantsHuman: false, upset: false };
/** The professional is told about the same unhappy conversation once in this time. */
const UPSET_QUIET_MS = 86_400_000;

const above = (answer: Answer, id: JudgeQuestionId): boolean =>
  answer?.kind === JudgeKind.noul && answer.probability >= JUDGE_THRESHOLDS[id];

/** Jev slow or down, or anything else wrong: nothing noticed, and the answer goes out as always. */
export async function watchMessage(
  { db, gateway, now }: { db: Db; gateway: AiGateway; now: Date },
  turn: RespondInput,
  { autonomy }: AgentInput,
): Promise<Watched> {
  const mensagem = turn.messages
    .map((message) => message.text ?? '')
    .join('\n')
    .trim();
  if (autonomy !== Autonomy.auto || !mensagem) return NOTHING;
  try {
    const answers = await gateway.judge(turn, { state: { mensagem }, questions: QUESTIONS });
    const wantsHuman = above(answers.wantsHuman, JudgeQuestionId.wantsHuman);
    if (!above(answers.upset, JudgeQuestionId.frustration)) return { wantsHuman, upset: false };
    const since = new Date(now.getTime() - UPSET_QUIET_MS);
    const told = await db.withTenant(turn.tenantId, (tx) =>
      upsetNotedSince(tx, turn.conversationId, since),
    );
    return { wantsHuman, upset: !told };
  } catch {
    return NOTHING;
  }
}

/** The answer stays (it may confirm a booking of this turn); the handoff is said after it. */
export function withWatched(
  reply: TurnReply,
  { wantsHuman, upset }: Watched,
  { profile }: AgentInput,
): TurnReply {
  const noted = upset ? { ...reply, upset } : reply;
  if (!wantsHuman || reply.handoff || reply.mode !== DeliveryMode.send) return noted;
  const text = `${reply.text}\n\n${AgentCopy.handoffNotice(profile)}`;
  return { ...noted, text, handoff: true, handoffReason: HandoffReason.asked_person };
}
