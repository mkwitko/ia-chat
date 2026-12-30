// H-212, H-290: every automatic message whose text the professional can edit, the names each one can
// use between braces, and the text that goes out while there is no own one.

export const AutoMessageKind = {
  confirmation: 'confirmation',
  reminder: 'reminder',
  riskReminder: 'riskReminder',
  reminderNear: 'reminderNear',
  returnAlert: 'returnAlert',
  satisfaction: 'satisfaction',
  // H-290: these had a fixed text until 29/12/2026.
  noShow: 'noShow',
  reviewRequest: 'reviewRequest',
  waitlistOffer: 'waitlistOffer',
  anamnesisLink: 'anamnesisLink',
  // H-281: the text for who is already a client; without one, the common text goes out.
  confirmationReturning: 'confirmationReturning',
  reminderReturning: 'reminderReturning',
  riskReminderReturning: 'riskReminderReturning',
  reminderNearReturning: 'reminderNearReturning',
} as const;
export type AutoMessageKind = (typeof AutoMessageKind)[keyof typeof AutoMessageKind];

export const AutoPlaceholder = {
  name: 'nome',
  service: 'servico',
  date: 'data',
  time: 'hora',
  /** The address and how to arrive, together. */
  place: 'local',
  /** H-281: the address alone. */
  address: 'endereco',
  business: 'consultorio',
} as const;
export type AutoPlaceholder = (typeof AutoPlaceholder)[keyof typeof AutoPlaceholder];

const { name, service, date, time, place, address, business } = AutoPlaceholder;
const APPOINTMENT: readonly AutoPlaceholder[] = [
  name,
  service,
  date,
  time,
  place,
  address,
  business,
];

export const AUTO_MESSAGE_PLACEHOLDERS: Record<AutoMessageKind, readonly AutoPlaceholder[]> = {
  confirmation: APPOINTMENT,
  reminder: APPOINTMENT,
  riskReminder: APPOINTMENT,
  reminderNear: APPOINTMENT,
  returnAlert: [name, service, business],
  satisfaction: [name, business],
  noShow: [name, service, date, time, business],
  reviewRequest: [name, business],
  waitlistOffer: [name, service, date, time, business],
  anamnesisLink: [name, business],
  confirmationReturning: APPOINTMENT,
  reminderReturning: APPOINTMENT,
  riskReminderReturning: APPOINTMENT,
  reminderNearReturning: APPOINTMENT,
};

const DEFAULTS = {
  confirmation:
    '✅ *Agendamento confirmado*\n\n{servico}\n{data} às {hora}\n📍 {local}\n\nQualquer dúvida, estou à disposição.',
  reminder:
    '⏰ *Lembrete do seu horário*\n\n{servico}\n{data} às {hora}\n📍 {local}\n\nVocê confirma presença?',
  riskReminder:
    '🔔 *Garanta o seu lugar*\n\n{servico}\n{data} às {hora}\n📍 {local}\n\nPode confirmar que você vem?',
  reminderNear: '⏰ *Seu horário está chegando*\n\n{servico} às {hora}\n📍 {local}',
  returnAlert:
    'Olá, {nome}! 👋\n\nJá faz um tempo desde o seu último atendimento de {servico} no {consultorio}.\n\nQue tal deixar o próximo combinado? É só responder aqui.',
  satisfaction: 'Oi, {nome}! 👋\n\nComo foi o seu atendimento hoje no {consultorio}?',
  noShow:
    'Oi! Sentimos sua falta no horário de {data} às {hora}. Quer remarcar? Me diga um dia e um período que fiquem bons para você.',
  reviewRequest:
    'Oi! Foi um prazer te atender. Se puder, deixe uma avaliação rápida para ajudar outras pessoas a nos encontrar. Obrigado!',
  waitlistOffer:
    'Abriu um horário que você pediu: {servico} em {data} às {hora}. Quer ficar com ele?',
  anamnesisLink:
    '{consultorio} preparou algumas perguntas para se preparar para a sua primeira consulta.',
} as const;
export const AUTO_MESSAGE_DEFAULTS: Record<AutoMessageKind, string> = {
  ...DEFAULTS,
  confirmationReturning: DEFAULTS.confirmation,
  reminderReturning: DEFAULTS.reminder,
  riskReminderReturning: DEFAULTS.riskReminder,
  reminderNearReturning: DEFAULTS.reminderNear,
};

/** A text without these would leave the client guessing what they are accepting. */
export const REQUIRED_PLACEHOLDERS: Partial<Record<AutoMessageKind, readonly AutoPlaceholder[]>> = {
  waitlistOffer: [date, time],
};
