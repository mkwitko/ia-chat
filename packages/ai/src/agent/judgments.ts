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
  talkIgnored: 'conversa_sem_resposta',
  talkRepeated: 'conversa_repetida',
  talkMisunderstood: 'conversa_mal_entendida',
  talkUpset: 'conversa_insatisfeita',
  awaitsAnswer: 'espera_resposta',
  fileNeedsAnswer: 'arquivo_pede_resposta',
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
  opt_out: noul(
    'Na `mensagem`, o paciente pede para não receber mais mensagens deste consultório?',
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
  // H-307: the assistant comes back by itself only for this.
  espera_resposta: noul(
    'O `profissional` parou de responder a `conversa`. As últimas falas da `pessoa`, depois da última resposta que ela recebeu, trazem uma pergunta ou um pedido ao consultório que a recepção precisa responder agora (horário, marcar, trocar, cancelar, preço, endereço, dúvida)? Responda não se ela só concorda, agradece, comenta, conta algo, avisa o que vai fazer, diz que aguarda, manda algo que o profissional pediu, conversa de assunto particular, ou se a fala só faz sentido para o profissional.',
  ),
  // H-309: a file alone, of a kind with no fixed answer.
  arquivo_pede_resposta: noul(
    'A `pessoa` acabou de mandar, sem escrever nada, o `arquivo` descrito. Pelo que se lê na `conversa`, a recepção do consultório precisa responder a ela agora sobre esse arquivo (mostra onde está ao chegar, responde ao que o consultório pediu, ou completa a pergunta, o problema ou a queixa que ela acabou de contar e que ainda não teve resposta)? Responda não se parece assunto particular ou brincadeira, se não tem relação com o que se falava, ou se a conversa está vazia ou encerrada.',
  ),
};

/** Measured in E-07 (spec 04, "Resultado da avaliação"). */
export const JUDGE_THRESHOLDS: Readonly<Record<JudgeQuestionId, number>> = {
  urgente: 0.5,
  pede_humano: 0.4,
  opt_out: 0.3,
  fora_do_escopo: 0.55,
  confirmou_horario: 0.35,
  orientacao_clinica: 0.85,
  informacao_de_saude: 0.6,
  frustracao: 0.4,
  // H-301 (looks-personal.ts, 30/12/2026): clients reach 0.18, most friends start at 0.24.
  fora_do_consultorio: 0.22,
  profissional_e_cliente: 0.7,
  conversa_sem_resposta: 0.5,
  conversa_repetida: 0.5,
  conversa_mal_entendida: 0.3,
  conversa_insatisfeita: 0.5,
  espera_resposta: 0.5,
  // H-309 (file-needs-answer.ts, 01/01/2027): needed from 0.77 up, not needed up to 0.52.
  arquivo_pede_resposta: 0.65,
};
