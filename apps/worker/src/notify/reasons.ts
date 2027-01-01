// What makes the assistant call the professional (spec 10, "Notificações"; spec 03, RF-35).

export const NotifyReason = {
  urgency: 'urgency',
  handoff: 'handoff',
  turnTimeout: 'turn_timeout',
  handoffReminder: 'handoff_reminder',
  draftPending: 'draft_pending',
  draftReminder: 'draft_reminder',
  /** H-251: tapped "Remarcar" while the professional has the conversation. */
  reminderMove: 'reminder_move',
  /** H-258: a new time agreed in the chat did not fit the agenda. */
  chatMoveFailed: 'chat_move_failed',
  chatBooked: 'chat_booked',
  chatBookFailed: 'chat_book_failed',
  usageWarning: 'usage_warning',
  usageFull: 'usage_full',
  waitlistSlot: 'waitlist_slot',
  noShow: 'no_show',
  leadFollowUp: 'lead_follow_up',
  reviewRequest: 'review_request',
  /** H-134: a client answered "Poderia melhorar" after the visit. Private: only the professional. */
  unhappyVisit: 'unhappy_visit',
  /** H-270: the assistant answered someone who does not look like a patient. */
  looksPersonal: 'looks_personal',
  /** H-299: the client sounds irritated or let down; the assistant goes on answering. */
  clientUpset: 'client_upset',
  /** H-301: the assistant goes on answering; the professional only needs to know. */
  visitMoved: 'visit_moved',
  clientAbsent: 'client_absent',
  clientArrived: 'client_arrived',
  /** H-302: already inside, or rang and nobody came. */
  clientWaiting: 'client_waiting',
  /** H-305: a photo or document to look at; the assistant goes on answering. */
  clientFile: 'client_file',
  /** H-310: says they paid; the assistant goes on answering. */
  clientPaid: 'client_paid',
  /** H-303: minutes later, and nobody answered in the conversation. */
  clientStillWaiting: 'client_still_waiting',
} as const;
export type NotifyReason = (typeof NotifyReason)[keyof typeof NotifyReason];

export interface Notice {
  title: string;
  body: string;
  /** Panel path the notification opens. */
  url: string;
  /** One notification per conversation: a newer one replaces the older (grouping). */
  tag: string;
  /** Emergencies ask the push service for immediate delivery. */
  urgent: boolean;
  /** Buttons under the notification (Android, desktop; iOS ignores them). Open only: see H-71. */
  actions?: { action: string; title: string }[];
}

interface Copy {
  title: string;
  body: string;
}

// RN-38: no message content, no patient name. Only what happened and where to tap.
const COPY: Record<NotifyReason, Copy> = {
  urgency: {
    title: 'Possível urgência',
    body: 'Um paciente precisa de você agora. Toque para abrir a conversa.',
  },
  handoff: {
    title: 'Paciente precisa de você',
    body: 'O assistente passou uma conversa para você.',
  },
  turn_timeout: {
    title: 'Resposta atrasada',
    body: 'O assistente demorou e pediu ao paciente que aguarde. Confira a conversa.',
  },
  handoff_reminder: {
    title: 'Paciente ainda espera por você',
    body: 'Uma conversa que o assistente passou para você segue sem resposta.',
  },
  reminder_move: {
    title: 'Paciente quer remarcar',
    body: 'Ele respondeu ao lembrete pedindo outro horário. A conversa está com você.',
  },
  chat_move_failed: {
    title: 'O horário combinado não coube na agenda',
    body: 'Você combinou um novo horário na conversa, mas ele já está ocupado. O agendamento continua no horário antigo.',
  },
  chat_booked: {
    title: 'Horário marcado pela conversa',
    body: 'Você combinou um horário com um paciente e ele já está na agenda. Toque para conferir ou desfazer.',
  },
  chat_book_failed: {
    title: 'O horário combinado já está ocupado',
    body: 'Você combinou um horário na conversa, mas já há outro compromisso nele. Nada foi marcado: confira a agenda.',
  },
  draft_pending: {
    title: 'Rascunho para aprovar',
    body: 'O assistente escreveu uma resposta e espera o seu OK antes de enviar.',
  },
  draft_reminder: {
    title: 'Rascunho sem aprovação',
    body: 'Uma resposta continua esperando o seu OK. Nada foi enviado ao paciente.',
  },
  usage_warning: {
    title: 'Você usou 80% das conversas do mês',
    body: 'Toque para ver o uso e, se quiser, definir um teto para o excedente.',
  },
  usage_full: {
    title: 'As conversas do mês acabaram',
    body: 'O atendimento continua. O que passar da franquia é cobrado como excedente.',
  },
  waitlist_slot: {
    title: 'Horário livre para a lista de espera',
    body: 'Abriu um horário e um cliente da lista não pôde ser avisado pelo assistente. Toque para falar com ele.',
  },
  review_request: {
    title: 'Pedido de avaliação não enviado',
    body: 'O assistente não pôde pedir a avaliação a um cliente que compareceu. Toque se quiser pedir você mesmo.',
  },
  lead_follow_up: {
    title: 'Cliente sem resposta',
    body: 'O assistente não pôde fazer o contato de retorno combinado. Toque para falar com o cliente.',
  },
  unhappy_visit: {
    title: 'Um cliente disse que o atendimento poderia melhorar',
    body: 'A resposta ficou só com você. Toque para abrir a conversa, se quiser falar com ele.',
  },
  looks_personal: {
    title: 'Parece um contato pessoal',
    body: 'O assistente respondeu alguém que não parece paciente. Toque para marcar como contato pessoal, se for.',
  },
  client_upset: {
    title: 'Um cliente parece insatisfeito',
    body: 'O assistente continua respondendo. Toque para ler a conversa e, se quiser, assumir.',
  },
  visit_moved: {
    title: 'Um horário mudou em cima da hora',
    body: 'O assistente remarcou um atendimento e a agenda já está atualizada. Toque para conferir.',
  },
  client_absent: {
    title: 'Um cliente avisou que não vem',
    body: 'O horário não estava na agenda do sistema. O assistente continua respondendo. Toque para ler.',
  },
  client_arrived: {
    title: 'Um cliente chegou',
    body: 'O assistente já explicou como entrar. Toque para abrir a conversa.',
  },
  client_waiting: {
    title: 'Cliente esperando na porta',
    body: 'A pessoa já entrou, tocou ou não consegue entrar. Toque para responder.',
  },
  client_file: {
    title: 'Um cliente mandou um arquivo',
    body: 'O assistente confirmou que recebeu e continua atendendo. Toque para ver.',
  },
  client_paid: {
    title: 'Um cliente disse que pagou',
    body: 'O assistente não confirmou o pagamento e continua atendendo. Toque para conferir.',
  },
  client_still_waiting: {
    title: 'Cliente ainda na porta?',
    body: 'Você ainda não respondeu na conversa. Se já abriu a porta, pode ignorar.',
  },
  no_show: {
    title: 'Cliente faltou',
    body: 'O assistente não pôde perguntar sobre a remarcação. Toque para falar com o cliente.',
  },
};

/** H-71: the draft is never approved from the notification, only opened (no content to see). */
const OPEN_ACTION = { action: 'open', title: 'Abrir' };
const DRAFT_REASONS: ReadonlySet<NotifyReason> = new Set([
  NotifyReason.draftPending,
  NotifyReason.draftReminder,
]);
/** Somebody needs the professional right now. */
const URGENT_REASONS: ReadonlySet<NotifyReason> = new Set([
  NotifyReason.urgency,
  NotifyReason.clientWaiting,
  NotifyReason.clientStillWaiting,
]);
const CONVERSATION_PATH = '/conversas/';
const USAGE_PATH = '/mais/conta/plano-e-uso';
const USAGE_REASONS: ReadonlySet<NotifyReason> = new Set([
  NotifyReason.usageWarning,
  NotifyReason.usageFull,
]);

export function buildNotice(reason: NotifyReason, conversationId: string): Notice {
  const urgent = URGENT_REASONS.has(reason);
  // About the account, not one conversation.
  if (USAGE_REASONS.has(reason)) return { ...COPY[reason], url: USAGE_PATH, tag: reason, urgent };
  return {
    ...COPY[reason],
    url: `${CONVERSATION_PATH}${conversationId}`,
    tag: conversationId,
    urgent,
    ...(DRAFT_REASONS.has(reason) && { actions: [OPEN_ACTION] }),
  };
}
