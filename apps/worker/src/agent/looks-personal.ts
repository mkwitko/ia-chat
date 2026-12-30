import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
  type JudgeAnswers,
} from '@app/ai';
import {
  Autonomy,
  isKnownClient,
  MessageAuthor,
  personalSuggested,
  type Db,
  type Tx,
} from '@app/db';
import type { RespondInput } from '../conversation/turn.ts';
import type { AgentInput } from './context.ts';

// H-270: the professional's number is also their own. A friend, a supplier, another company's robot
// or a clinic where the professional is the client is suggested as "Contato pessoal" (H-221). Only the
// professional marks it (owner's decision): until then the assistant keeps answering.

export interface SaidLine {
  author: MessageAuthor;
  text: string;
}

const SPEAKER: Readonly<Record<MessageAuthor, string>> = {
  [MessageAuthor.patient]: 'pessoa',
  [MessageAuthor.human]: 'profissional',
  [MessageAuthor.ai]: 'assistente do consultório',
  [MessageAuthor.system]: 'mensagem automática do consultório',
};
const RECENT_LINES = 12;
const LINE_CHARS = 400;

/** What Jev reads: who said what, oldest first. */
export const outsideState = (lines: readonly SaidLine[], specialty: string) => ({
  consultorio: specialty,
  conversa: lines.map(({ author, text }) => `${SPEAKER[author]}: ${text.slice(0, LINE_CHARS)}`),
});

export const OUTSIDE_QUESTIONS = {
  outside: JUDGE_QUESTIONS[JudgeQuestionId.outsideClinic],
  professionalIsClient: JUDGE_QUESTIONS[JudgeQuestionId.professionalIsClient],
};

type Answers = JudgeAnswers<typeof OUTSIDE_QUESTIONS>;

const above = (answer: Answers[keyof Answers], id: JudgeQuestionId): boolean =>
  answer?.kind === JudgeKind.noul && answer.probability >= JUDGE_THRESHOLDS[id];

export const isOutside = ({ outside, professionalIsClient }: Answers): boolean =>
  above(outside, JudgeQuestionId.outsideClinic) ||
  above(professionalIsClient, JudgeQuestionId.professionalIsClient);

/**
 * True when the professional should be asked to mark the contact as personal. The reply goes out
 * either way. Jev slow or down, or anything else wrong: no question.
 */
export async function looksPersonal(
  { db, gateway }: { db: Db; gateway: AiGateway },
  turn: RespondInput,
  input: AgentInput,
): Promise<boolean> {
  if (input.autonomy !== Autonomy.auto) return false;
  try {
    const lines = await db.withTenant(turn.tenantId, (tx) =>
      linesToJudge(tx, turn.conversationId, input.contactId),
    );
    if (!lines.some(({ author }) => author === MessageAuthor.patient)) return false;
    const state = outsideState(lines, input.profile.specialty ?? '');
    return isOutside(await gateway.judge(turn, { state, questions: OUTSIDE_QUESTIONS }));
  } catch {
    return false; // the patient's answer never waits for, or fails with, a suggestion
  }
}

/** Nothing for a client (any visit on file, or marked as one) or a conversation already suggested. */
async function linesToJudge(
  tx: Tx,
  conversationId: string,
  contactId: string,
): Promise<SaidLine[]> {
  if (await isKnownClient(tx, contactId)) return [];
  if (await personalSuggested(tx, conversationId)) return [];
  const rows = await tx.message.findMany({
    where: { conversationId, imported: false, deletedAt: null, text: { not: null } },
    orderBy: { createdAt: 'desc' },
    take: RECENT_LINES,
    select: { author: true, text: true },
  });
  return rows.toReversed().map(({ author, text }) => ({ author, text: text ?? '' }));
}
