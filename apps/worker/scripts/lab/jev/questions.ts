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
} as const;
export type Decision = (typeof Decision)[keyof typeof Decision];

export const QUESTIONS: Readonly<Record<Decision, JudgeQuestion>> = {
  [Decision.open]: JUDGE_QUESTIONS[JudgeQuestionId.openRequest],
  [Decision.question]: noul(
    'O horário em `agendamento` acabou de ser marcado. A `duvida` é uma pergunta ou pedido que o próprio `cliente` fez na `conversa` e que continua sem resposta? Não é, se foi o `profissional` ou o `assistente` quem falou disso, se é só um comentário ou uma informação do cliente, se o agendamento já resolveu, se alguém já respondeu ou se o cliente desistiu.',
  ),
  [Decision.optOut]: noul(
    'Com a `mensagem`, a pessoa pede para este consultório parar de mandar mensagens para ela? Não é, se ela quer parar ou mudar outra coisa: um horário, a lista de espera, um tratamento, um remédio, o jeito de ser chamada ou só um tipo de aviso.',
  ),
  [Decision.returning]: noul(
    'Pela `mensagem`, em resposta à `mensagem_anterior` do consultório (se houver), a própria pessoa já foi atendida neste consultório antes? Não conta atendimento em outro lugar, nem de parente ou conhecido, nem a dor que voltou.',
  ),
  [Decision.healthAdvice]: noul(
    'Na `mensagem`, a pessoa pede orientação de saúde para si: o que tomar, passar, fazer ou evitar, se pode fazer algo com a dor que tem, ou se o que sente é grave? Não conta contar o que já fez ou sente, nem perguntar sobre o serviço, o preço, o horário ou o que levar.',
  ),
  [Decision.specialDeal]: noul(
    'Na `mensagem`, a pessoa pede para pagar menos, pagar em condição especial ou que o consultório abra uma exceção às suas regras ou horários? Não conta perguntar o preço, as formas de pagamento, os pacotes ou o horário de funcionamento.',
  ),
  [Decision.promised]: noul(
    'A `resposta_da_recepcao` diz que alguém ainda vai responder, verificar ou dar retorno à pessoa sobre um assunto? Não conta oferta que depende de a pessoa querer, lembrete automático, aviso de lista de espera, nem algo que acontece na consulta.',
  ),
  [Decision.leftOut]: noul(
    'A `mensagem_do_cliente` traz alguma pergunta ou pedido, mesmo sem ponto de interrogação, que a `resposta_da_recepcao` deixou sem nenhuma menção? Dizer que não sabe, que o profissional vai responder ou que o valor é fixo já é resposta. Não conta cumprimento, brincadeira nem pergunta retórica.',
  ),
  [Decision.accepted]: noul(
    'A `recepcao` ofereceu horários. Com a `resposta_do_cliente`, a pessoa escolheu ou aceitou exatamente quinta às 9h? Se há mais de um horário na oferta, só conta quando a resposta aponta esse. Não conta se ela só repete o dia, fica em dúvida, deixa para depois, pergunta outra coisa ou quer outro horário.',
  ),
};
