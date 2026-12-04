// H-72 configuration matrix: the fictitious settings a matrix cell can switch on. No real data.

/** Example messages per formality; emoji is stripped when the cell says "never". */
export const FORMAL_EXAMPLES = [
  'Olá! Como posso ajudar?',
  'Tenho terça às 15h ou quarta às 10h. Qual horário prefere?',
  'Agendamento confirmado. Qualquer dúvida, estou à disposição.',
] as const;

export const INFORMAL_EXAMPLES = [
  'Oi! Como posso te ajudar? 😊',
  'Tenho terça às 15h ou quarta às 10h. Qual fica melhor pra você?',
  'Prontinho, ficou agendado! Qualquer coisa é só chamar 👍',
] as const;

/** The ready chiropractic roteiro of the panel (apps/web/.../playbook-defaults.ts, H-77). */
export const PLAYBOOK_STEPS = [
  'Cumprimente a pessoa pelo nome, se souber, e diga de onde fala.',
  'Pergunte o que está incomodando e há quanto tempo, sem avaliar.',
  'Explique como é a primeira consulta: conversa, avaliação e o primeiro ajuste.',
  'Ofereça os 2 horários livres mais próximos e pergunte qual fica melhor.',
  'Se o serviço pede sinal, explique como pagar antes de confirmar o horário.',
  'Depois de marcar, mande o endereço e como chegar.',
] as const;

/** Busy times read from the professional's Google Calendar (they only remove free slots). */
export const GOOGLE_BUSY: readonly { serviceId: string; start: string }[] = [
  { serviceId: 'avaliacao', start: '2027-01-04T15:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-04T16:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-05T15:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-06T10:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-06T11:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-07T14:00:00-03:00' },
];

/** H-52: the evaluation asks a Pix deposit when the cell turns deposits on. */
export const DEPOSIT = {
  serviceId: 'avaliacao',
  amountCents: 5_000,
  holdMinutes: 60,
  status: 'aguardando',
  instruction:
    'O horário fica reservado até expira_em, esperando o sinal. O código Pix copia e cola vai numa mensagem separada logo depois da sua; não escreva o código. Diga o valor, o prazo e que o profissional confirma o recebimento. Nunca diga que o pagamento foi recebido.',
} as const;
