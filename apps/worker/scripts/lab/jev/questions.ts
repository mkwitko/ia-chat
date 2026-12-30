import { JUDGE_QUESTIONS, JudgeKind, JudgeQuestionId, type JudgeQuestion } from '@app/ai';

// H-295: the questions measured against today's word lists. Nothing here runs in production: a
// question that wins on the check goes to `judgments.ts` in its own change.

const noul = (instructions: string): JudgeQuestion => ({ kind: JudgeKind.noul, instructions });

export const Decision = {
  open: 'pedido_em_aberto',
  question: 'duvida_real',
  optOut: 'parar_mensagens',
  returning: 'ja_foi_atendido',
  healthAdvice: 'pede_orientacao',
  specialDeal: 'pede_condicao_especial',
  promised: 'promete_resposta',
  leftOut: 'pergunta_ignorada',
  accepted: 'aceitou_horario',
  human: 'pede_humano',
  upset: 'frustracao',
  talkIgnored: 'conversa_sem_resposta',
  talkRepeated: 'conversa_repetida',
  talkMisunderstood: 'conversa_mal_entendida',
  talkUpset: 'conversa_insatisfeita',
} as const;
export type Decision = (typeof Decision)[keyof typeof Decision];

export const QUESTIONS: Readonly<Record<Decision, JudgeQuestion>> = {
  [Decision.open]: JUDGE_QUESTIONS[JudgeQuestionId.openRequest],
  [Decision.question]: noul(
    'O horário em `agendamento` acabou de ser marcado. A `duvida` é uma pergunta ou pedido que o próprio `cliente` fez na `conversa` e que continua sem resposta? Não é, se foi o `profissional` ou o `assistente` quem falou disso, se é só um comentário ou uma informação do cliente, se o agendamento já resolveu, se alguém já respondeu ou se o cliente desistiu.',
  ),
  [Decision.optOut]: JUDGE_QUESTIONS[JudgeQuestionId.optOut],
  [Decision.returning]: noul(
    'Pela `mensagem`, em resposta à `mensagem_anterior` do consultório (se houver), a própria pessoa já foi atendida neste consultório antes? Não conta atendimento em outro lugar, nem de parente ou conhecido, nem a dor que voltou.',
  ),
  [Decision.healthAdvice]: noul(
    'Na `mensagem`, a pessoa pede orientação de saúde para si: o que tomar, passar, fazer ou evitar, se pode fazer algo com a dor que tem, ou se o que sente é grave? Não conta contar o que já fez ou sente, nem perguntar sobre o serviço, o preço, o horário ou o que levar.',
  ),
  [Decision.specialDeal]: noul(
    'Na `mensagem`, a pessoa pede para pagar menos, pagar em condição especial ou que o consultório abra uma exceção às suas regras ou horários? Não conta perguntar o preço, as formas de pagamento, os pacotes ou o horário de funcionamento.',
  ),
  [Decision.promised]: JUDGE_QUESTIONS[JudgeQuestionId.promisedLater],
  [Decision.leftOut]: JUDGE_QUESTIONS[JudgeQuestionId.leftOut],
  [Decision.accepted]: JUDGE_QUESTIONS[JudgeQuestionId.acceptedSlot],
  [Decision.human]: JUDGE_QUESTIONS[JudgeQuestionId.wantsHuman],
  [Decision.upset]: JUDGE_QUESTIONS[JudgeQuestionId.frustration],
  [Decision.talkIgnored]: JUDGE_QUESTIONS[JudgeQuestionId.talkIgnored],
  [Decision.talkRepeated]: JUDGE_QUESTIONS[JudgeQuestionId.talkRepeated],
  [Decision.talkMisunderstood]: JUDGE_QUESTIONS[JudgeQuestionId.talkMisunderstood],
  [Decision.talkUpset]: JUDGE_QUESTIONS[JudgeQuestionId.talkUpset],
};
