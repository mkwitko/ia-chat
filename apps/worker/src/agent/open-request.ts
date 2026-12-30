import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
} from '@app/ai';
import type { Said } from './turn-text.ts';

// H-295: right after a booking, did the client ask something nobody answered? Jev reads who said
// what; the word rules of H-294 answer when it cannot. Measured in scripts/lab/jev/pending.ts.

const RECENT_LINES = 12;
const LINE_CHARS = 400;
const BOOKED = 'horário aceito pelo cliente na última mensagem';

const speaker = ({ patient, professional }: Said): string => {
  if (patient) return 'cliente';
  return professional ? 'profissional' : 'assistente';
};

/** What Jev reads, oldest first. */
export const openRequestState = (said: readonly Said[]) => ({
  conversa: said
    .slice(-RECENT_LINES)
    .map((one) => `${speaker(one)}: ${one.text.slice(0, LINE_CHARS)}`),
  agendamento: BOOKED,
});

/** true or false as judged; null: no answer in time, so the word rules decide. */
export type OpenRequestJudge = (said: readonly Said[]) => Promise<boolean | null>;

interface JudgeDeps {
  gateway: AiGateway;
  scope: { tenantId: string; conversationId: string };
}

/** One per turn: the booking and a question registered after it read the same answer. */
export function openRequestJudge({ gateway, scope }: JudgeDeps): OpenRequestJudge {
  const { tenantId, conversationId } = scope;
  let answer: Promise<boolean | null> | undefined;
  const ask = async (said: readonly Said[]) => {
    const { open } = await gateway.judge(
      { tenantId, conversationId },
      {
        state: openRequestState(said),
        questions: { open: JUDGE_QUESTIONS[JudgeQuestionId.openRequest] },
      },
    );
    return open?.kind === JudgeKind.noul
      ? open.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.openRequest]
      : null;
  };
  return (said) => (answer ??= ask(said).catch(() => null));
}
