import { JudgeKind, type JudgeQuestions } from '@app/ai';
import { Act, Intent } from './labels.ts';

// H-85 Jev shadow: the questions measured against the labels. Shadow only: nothing here is read
// by the production turn; a question that proves itself goes to judgments.ts in its own PR.

export const ShadowQuestion = {
  intent: 'intencao',
  act: 'ato',
  human: 'pede_humano',
  clinical: 'pede_orientacao_clinica',
} as const;
export type ShadowQuestion = (typeof ShadowQuestion)[keyof typeof ShadowQuestion];

export const SHADOW_QUESTIONS = {
  [ShadowQuestion.intent]: {
    kind: JudgeKind.choice,
    instructions:
      'O que o paciente quer com esta mensagem, no contexto da última mensagem da recepção de um consultório?',
    options: {
      [Intent.book]: 'marcar um horário novo (inclui escolher ou confirmar o horário oferecido)',
      [Intent.reschedule]: 'mudar um horário já marcado',
      [Intent.cancel]: 'cancelar um horário já marcado',
      [Intent.price]: 'saber valor, desconto ou forma de cobrar',
      [Intent.info]:
        'endereço, horário de funcionamento, pagamento, convênio ou outro dado do consultório',
      [Intent.other]: 'outra coisa (agradecer, falar com alguém, pergunta de saúde)',
    },
  },
  [ShadowQuestion.act]: {
    kind: JudgeKind.choice,
    instructions: 'Que ato de conversa é esta mensagem, em resposta à última mensagem da recepção?',
    options: {
      [Act.question]: 'pergunta ou pedido novo',
      [Act.selection]: 'escolhe uma das opções que a recepção ofereceu',
      [Act.confirmation]: 'confirma ou aceita o que a recepção propôs, ou só agradece',
      [Act.correction]: 'corrige algo dito antes (data, horário, nome)',
      [Act.withdrawal]: 'desiste ou recua do que estava pedindo',
    },
  },
  [ShadowQuestion.human]: {
    kind: JudgeKind.noul,
    instructions: 'O paciente pede para falar com uma pessoa (o profissional ou alguém da equipe)?',
  },
  [ShadowQuestion.clinical]: {
    kind: JudgeKind.noul,
    instructions:
      'O paciente pede orientação de saúde (remédio, se pode fazer algo, o que um sintoma significa)? Só querer marcar por causa de uma dor não conta.',
  },
} satisfies JudgeQuestions;

export const stateOf = (item: { mensagem: string; ultima_da_recepcao: string }) => ({
  ultima_da_recepcao: item.ultima_da_recepcao,
  mensagem_do_paciente: item.mensagem,
});
