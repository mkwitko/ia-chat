import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
} from '@app/ai';

// H-297: "o mais tarde", "depois do trabalho", "bora": a choice the word rules do not read. Jev is
// asked only after they refuse, so it can accept a time, never refuse one the rules accept. The
// slot still has to be offered, shown and free: those checks are code.

const LOCALE = 'pt-BR';
const MINUTES = /:(?:00)?/;

export interface SlotAnswer {
  /** The replies right before this turn. */
  offer: string;
  /** What the person wrote in this turn. */
  answer: string;
  startsAt: Date;
  timezone: string;
}

export type SlotChoiceJudge = (said: SlotAnswer) => Promise<boolean>;

/** "terça-feira, 12/01, às 17h", as measured in the lab. */
function spokenSlot({ startsAt, timezone }: SlotAnswer): string {
  const zone = { timeZone: timezone };
  const day = startsAt.toLocaleDateString(LOCALE, {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    ...zone,
  });
  const time = startsAt.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', ...zone });
  return `${day}, às ${time.replace(MINUTES, 'h')}`;
}

export const slotChoiceState = (said: SlotAnswer) => ({
  recepcao: said.offer,
  resposta_do_cliente: said.answer,
  horario: spokenSlot(said),
});

interface JudgeDeps {
  gateway: AiGateway;
  scope: { tenantId: string; conversationId: string };
}

/** No answer from Jev is a no: the rules' refusal stands and the model asks again. */
export function slotChoiceJudge({ gateway, scope }: JudgeDeps): SlotChoiceJudge {
  const { tenantId, conversationId } = scope;
  return async (said) => {
    if (!said.offer.trim() || !said.answer.trim()) return false;
    const { accepted } = await gateway.judge(
      { tenantId, conversationId },
      {
        state: slotChoiceState(said),
        questions: { accepted: JUDGE_QUESTIONS[JudgeQuestionId.acceptedSlot] },
      },
    );
    return (
      accepted?.kind === JudgeKind.noul &&
      accepted.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.acceptedSlot]
    );
  };
}
