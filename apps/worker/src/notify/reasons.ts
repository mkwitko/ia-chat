// What makes the assistant call the professional (spec 10, "Notificações"; spec 03, RF-35).

export const NotifyReason = {
  urgency: 'urgency',
  handoff: 'handoff',
  turnTimeout: 'turn_timeout',
  handoffReminder: 'handoff_reminder',
  draftPending: 'draft_pending',
  draftReminder: 'draft_reminder',
  usageWarning: 'usage_warning',
  usageFull: 'usage_full',
  waitlistSlot: 'waitlist_slot',
  noShow: 'no_show',
  leadFollowUp: 'lead_follow_up',
  reviewRequest: 'review_request',
  /** H-52: a Pix deposit waits for the professional's confirmation. */
  depositPending: 'deposit_pending',
  /** H-60: an unpaid deposit expired and the patient could not be told (window closed or human). */
  depositExpired: 'deposit_expired',
  /** H-53: the patient sent what looks like the receipt of a pending deposit. */
  receiptReceived: 'receipt_received',
  /** H-134: a client answered "Poderia melhorar" after the visit. Private: only the professional. */
  unhappyVisit: 'unhappy_visit',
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
  deposit_pending: {
    title: 'Sinal para confirmar',
    body: 'Um cliente marcou e vai pagar o sinal por Pix. Confira sua conta e confirme com um toque.',
  },
  receipt_received: {
    title: 'Comprovante de sinal recebido',
    body: 'Um cliente mandou o que parece o comprovante do sinal. Confira na sua conta e confirme com um toque.',
  },
  deposit_expired: {
    title: 'Sinal não pago, horário liberado',
    body: 'O prazo do sinal acabou e o horário foi liberado, mas o assistente não pôde avisar o cliente. Toque para falar com ele.',
  },
  unhappy_visit: {
    title: 'Um cliente disse que o atendimento poderia melhorar',
    body: 'A resposta ficou só com você. Toque para abrir a conversa, se quiser falar com ele.',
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
const CONVERSATION_PATH = '/conversas/';
const USAGE_PATH = '/mais/conta/plano-e-uso';
const DEPOSITS_PATH = '/sinais';
const USAGE_REASONS: ReadonlySet<NotifyReason> = new Set([
  NotifyReason.usageWarning,
  NotifyReason.usageFull,
]);

export function buildNotice(reason: NotifyReason, conversationId: string): Notice {
  const urgent = reason === NotifyReason.urgency;
  // About the account (or a list), not one conversation.
  if (USAGE_REASONS.has(reason)) return { ...COPY[reason], url: USAGE_PATH, tag: reason, urgent };
  if (reason === NotifyReason.depositPending || reason === NotifyReason.receiptReceived)
    return { ...COPY[reason], url: DEPOSITS_PATH, tag: reason, urgent };
  return {
    ...COPY[reason],
    url: `${CONVERSATION_PATH}${conversationId}`,
    tag: conversationId,
    urgent,
    ...(DRAFT_REASONS.has(reason) && { actions: [OPEN_ACTION] }),
  };
}
