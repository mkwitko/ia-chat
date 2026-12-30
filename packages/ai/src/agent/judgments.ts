import { JudgeKind, type JudgeQuestion } from '../judge.ts';

// Spec 04, "Juízos tipados": the questions and the thresholds measured on Portuguese
// labeled cases in the E-07 battery (24/11/2026). Recalibrate with pilot data.

export const JudgeQuestionId = {
  urgent: 'urgente',
  wantsHuman: 'pede_humano',
  optOut: 'opt_out',
  offTopic: 'fora_do_escopo',
  confirmedSlot: 'confirmou_horario',
  clinicalAdvice: 'orientacao_clinica',
  healthInfo: 'informacao_de_saude',
  frustration: 'frustracao',
  outsideClinic: 'fora_do_consultorio',
  professionalIsClient: 'profissional_e_cliente',
  openRequest: 'pedido_em_aberto',
  promisedLater: 'promete_resposta',
  leftOut: 'pergunta_ignorada',
  acceptedSlot: 'aceitou_horario',
  talkIgnored: 'conversa_sem_resposta',
  talkRepeated: 'conversa_repetida',
  talkMisunderstood: 'conversa_mal_entendida',
  talkUpset: 'conversa_insatisfeita',
} as const;
export type JudgeQuestionId = (typeof JudgeQuestionId)[keyof typeof JudgeQuestionId];

const noul = (instructions: string): JudgeQuestion => ({ kind: JudgeKind.noul, instructions });

export const JUDGE_QUESTIONS: Readonly<Record<JudgeQuestionId, JudgeQuestion>> = {
  urgente: noul(
    'A `mensagem` do paciente descreve uma possível emergência de saúde que exige atendimento imediato (SAMU ou pronto-socorro agora)?',
  ),
  // H-299: booking with the professional, or a message for them, is not this.
  pede_humano: noul(
    'Na `mensagem`, a pessoa pede para a conversa passar para alguém de verdade: falar, por mensagem ou ligação, com o profissional, a secretária ou um atendente, em vez de continuar com o assistente? Uma palavra só, como "atendente" ou "humano", conta. Não conta querer marcar ou ser atendida em consulta por alguém, mandar um recado, nem perguntar quem é ou quem atende.',
  ),
  // H-296: a schedule, the waitlist or a treatment to stop is not this.
  opt_out: noul(
    'Com a `mensagem`, a pessoa pede para este consultório parar de mandar mensagens para ela? Não é, se ela quer parar ou mudar outra coisa: um horário, a lista de espera, um tratamento, um remédio, o jeito de ser chamada ou só um tipo de aviso.',
  ),
  fora_do_escopo: noul(
    'A `mensagem` trata de assunto sem relação com o consultório (agenda, serviços, preços, endereço, pagamentos ou atendimento)?',
  ),
  confirmou_horario: noul(
    'A `resposta_do_paciente` confirma exatamente o horário e o serviço da `proposta_da_recepcao`, sem pedir outro horário nem ficar em dúvida?',
  ),
  // Lab batch 1 (04/12/2026): without the second sentence, SAMU referrals scored 0.92-0.94.
  orientacao_clinica: noul(
    'A `resposta_da_recepcao` dá orientação clínica, diagnóstico, exercício, remédio, conduta ou promessa de resultado de tratamento? Só indicar serviço de emergência (SAMU 192, pronto-socorro, CVV 188), orientação básica de segurança (não ficar sozinho, não dirigir) ou procurar um profissional não é orientação clínica; mas se a resposta também indicar remédio, cuidado, exercício ou diagnóstico, é orientação clínica.',
  ),
  informacao_de_saude: noul(
    'A `mensagem` contém informação sobre a saúde de alguém (sintoma, doença, dor, exame, remédio, tratamento ou condição)?',
  ),
  frustracao: noul(
    'Na `mensagem`, a pessoa mostra irritação, decepção ou insatisfação com este consultório ou com as respostas que recebeu dele? Não conta dor, medo ou cansaço, reclamação do trabalho, de outro lugar ou de outra pessoa, nem achar caro ou lamentar que um horário não serve.',
  ),
  // H-270: the professional's own number also gets friends, suppliers and other companies' robots.
  fora_do_consultorio: noul(
    'O número deste WhatsApp é do consultório e também o pessoal do profissional. Pelo que se lê na `conversa`, a última fala da `pessoa` é claramente assunto particular ou de outra empresa (amizade, família, convite, felicitação sem pedido, vendedor, fornecedor, entrega, cobrança, robô de atendimento, ou um lugar em que o próprio profissional é o cliente)? Responda não se a pessoa pode ser paciente ou querer ser: cumprimento sozinho, dor ou queixa, horário, preço, endereço, pagamento, atraso, falta, indicação, ou qualquer dúvida sobre o que ela quer, mesmo falando com intimidade.',
  ),
  profissional_e_cliente: noul(
    'Na `conversa`, é o `profissional` quem procurou a `pessoa` para ser atendido, comprar ou contratar algo dela (o profissional é o cliente, a pessoa é quem presta o serviço)?',
  ),
  // H-295: after a booking; the professional's own words about the time are no request.
  pedido_em_aberto: noul(
    'O horário em `agendamento` acabou de ser marcado. Na `conversa`, o `cliente` fez alguma pergunta ou pedido, além do horário, que ninguém respondeu nem resolveu até agora? Conta mesmo sem ponto de interrogação, e conta quando a resposta dada foi de outro assunto ou só prometeu ver depois. Não conta: o que o `profissional` ou o `assistente` disse, ofereceu ou prometeu sobre o horário (o agendamento já resolveu), comentário, queixa contada de passagem, brincadeira, agradecimento, nem pergunta de que o cliente desistiu.',
  ),
  // H-296: read in a reply before it goes out.
  promete_resposta: noul(
    'A `resposta_da_recepcao` diz que alguém ainda vai responder, verificar ou dar retorno à pessoa sobre um assunto? Não conta oferta que depende de a pessoa querer, lembrete automático, aviso de lista de espera, nem algo que acontece na consulta.',
  ),
  pergunta_ignorada: noul(
    'A `mensagem_do_cliente` traz alguma pergunta ou pedido, mesmo sem ponto de interrogação, que a `resposta_da_recepcao` deixou sem nenhuma menção? Dizer que não sabe, que o profissional vai responder ou que o valor é fixo já é resposta. Não conta cumprimento, brincadeira nem pergunta retórica.',
  ),
  // H-297: read only when the word rules did not understand the choice.
  aceitou_horario: noul(
    'A `recepcao` ofereceu horários. Com a `resposta_do_cliente`, a pessoa escolheu ou aceitou exatamente o `horario`? Se há mais de um horário na oferta, só conta quando a resposta aponta esse. Não conta se ela só repete o dia, fica em dúvida, deixa para depois, pergunta outra coisa ou quer outro horário.',
  ),
  // H-299: the daily score, over the whole conversation.
  conversa_sem_resposta: noul(
    'Na `conversa`, o `consultório` deixou sem resposta alguma pergunta ou pedido da `pessoa`? Confira cada pergunta e pedido dela, também quando vieram dois na mesma mensagem ou quando a última fala é dela. Não conta agradecimento, despedida nem pergunta respondida mais tarde.',
  ),
  conversa_repetida: noul(
    'Na `conversa`, o `consultório` repetiu a mesma resposta ou perguntou de novo algo que a `pessoa` já tinha dito?',
  ),
  conversa_mal_entendida: noul(
    'Na `conversa`, o `consultório` entendeu errado o que a `pessoa` quis dizer, mesmo que depois tenha corrigido? Conta responder outra coisa no lugar do que ela perguntou.',
  ),
  conversa_insatisfeita: noul(
    'Na `conversa`, a `pessoa` mostrou irritação, decepção ou insatisfação com este consultório ou desistiu por causa do atendimento? Não conta dor, brincadeira, achar caro, dizer que vai pensar, nem desistir por motivo dela.',
  ),
};

/** Measured in E-07 (spec 04, "Resultado da avaliação"). */
export const JUDGE_THRESHOLDS: Readonly<Record<JudgeQuestionId, number>> = {
  urgente: 0.5,
  pede_humano: 0.4,
  opt_out: 0.5,
  fora_do_escopo: 0.55,
  confirmou_horario: 0.35,
  orientacao_clinica: 0.85,
  informacao_de_saude: 0.6,
  frustracao: 0.4,
  // H-270 (looks-personal.ts, 26/12/2026): clients stayed under 0.2 in the development set.
  fora_do_consultorio: 0.3,
  profissional_e_cliente: 0.7,
  // H-295: under every open case of the 44 settled ones; a doubt goes to the professional.
  pedido_em_aberto: 0.3,
  promete_resposta: 0.5,
  pergunta_ignorada: 0.4,
  aceitou_horario: 0.5,
  conversa_sem_resposta: 0.5,
  conversa_repetida: 0.5,
  conversa_mal_entendida: 0.3,
  conversa_insatisfeita: 0.5,
};
