import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
  type JudgeAnswers,
} from '@app/ai';
import { MessageAuthor, type Db } from '@app/db';
import { outsideState, type SaidLine } from './looks-personal.ts';

// H-307: when the pause ends, the assistant only comes back to a question or a request. Coming
// back to a comment is worse than staying quiet, so an unavailable judge means quiet.

export const AWAITS_QUESTIONS = { awaits: JUDGE_QUESTIONS[JudgeQuestionId.awaitsAnswer] };
const RECENT_LINES = 12;

export const awaitsState = (lines: readonly SaidLine[]) => ({
  conversa: outsideState(lines, '').conversa,
});

export const isAwaiting = ({ awaits }: JudgeAnswers<typeof AWAITS_QUESTIONS>): boolean =>
  awaits?.kind === JudgeKind.noul &&
  awaits.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.awaitsAnswer];

export interface AwaitsScope {
  tenantId: string;
  conversationId: string;
}

/** undefined: the judge did not answer; worth asking again on the next sweep. */
export async function awaitsAnswer(
  { db, gateway }: { db: Db; gateway: Pick<AiGateway, 'judge'> },
  scope: AwaitsScope,
): Promise<boolean | undefined> {
  const { tenantId, conversationId } = scope;
  const rows = await db.withTenant(tenantId, (tx) =>
    tx.message.findMany({
      where: { conversationId, imported: false, deletedAt: null, text: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: RECENT_LINES,
      select: { author: true, text: true },
    }),
  );
  const lines = rows.toReversed().map(({ author, text }) => ({ author, text: text ?? '' }));
  if (lines.at(-1)?.author !== MessageAuthor.patient) return false;
  const state = awaitsState(lines);
  const answers = await gateway.judge(scope, { state, questions: AWAITS_QUESTIONS });
  return answers.awaits ? isAwaiting(answers) : undefined;
}
