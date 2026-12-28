import * as z from 'zod';

// H-212 (spec 03, "Mensagens automáticas"): inside the 24 h window the automatic messages are
// free text, so the professional can edit them. Outside it, the approved Meta template goes out
// unchanged (templates.ts). Absent text = the default below. The opt-out and the "how to answer"
// lines are appended by the system and are not editable.

export const AutoMessageKind = {
  confirmation: 'confirmation',
  reminder: 'reminder',
  riskReminder: 'riskReminder',
  reminderNear: 'reminderNear',
  returnAlert: 'returnAlert',
  satisfaction: 'satisfaction',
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
} as const;
export const AUTO_MESSAGE_DEFAULTS: Record<AutoMessageKind, string> = {
  ...DEFAULTS,
  confirmationReturning: DEFAULTS.confirmation,
  reminderReturning: DEFAULTS.reminder,
  riskReminderReturning: DEFAULTS.riskReminder,
  reminderNearReturning: DEFAULTS.reminderNear,
};

/** Added by the system after the text; the professional never edits it. */
export const OPT_OUT_LINE = 'Para não receber mais avisos como este, responda PARAR.';
/** Reminders on the QR code connection have no buttons: the way to answer is spelled out. */
export const ANSWER_LINE =
  'Responda *CONFIRMAR* para confirmar ou *REMARCAR* para escolher outro horário.';
const WITH_ANSWER_LINE: ReadonlySet<AutoMessageKind> = new Set([
  AutoMessageKind.reminder,
  AutoMessageKind.riskReminder,
]);
const WITH_OPT_OUT: ReadonlySet<AutoMessageKind> = new Set([AutoMessageKind.returnAlert]);

const NO_ADDRESS = 'o endereço combinado';
/** Same fallbacks the Meta templates use for a missing value. */
const FALLBACK: Record<AutoPlaceholder, string> = {
  nome: 'tudo bem',
  servico: '',
  data: '',
  hora: '',
  local: NO_ADDRESS,
  endereco: NO_ADDRESS,
  consultorio: 'nosso consultório',
};

export const AUTO_MESSAGE_MAX_LENGTH = 600;
const BRACES = /\{([^{}]*)\}/g;
const LINK = /https?:|www\.|\b[\w-]+\.(?:com|net|org|br|me|io|app|link)\b/i;

export const AutoTextProblem = {
  empty: 'empty',
  tooLong: 'too_long',
  link: 'link',
  placeholder: 'placeholder',
} as const;
export type AutoTextProblem = (typeof AutoTextProblem)[keyof typeof AutoTextProblem];

/** The first problem of a text for this kind, or null when it can be saved. */
export function autoTextProblem(kind: AutoMessageKind, text: string): AutoTextProblem | null {
  if (text.trim().length === 0) return AutoTextProblem.empty;
  if (text.length > AUTO_MESSAGE_MAX_LENGTH) return AutoTextProblem.tooLong;
  if (LINK.test(text)) return AutoTextProblem.link;
  const allowed: readonly string[] = AUTO_MESSAGE_PLACEHOLDERS[kind];
  const unknown = [...text.matchAll(BRACES)].some((match) => !allowed.includes(match[1] ?? ''));
  return unknown ? AutoTextProblem.placeholder : null;
}

const KINDS = Object.values(AutoMessageKind);

/** What the tenant stores: only the kinds with an own text, each one valid for its kind. */
export const autoMessagesSchema = z
  .object(Object.fromEntries(KINDS.map((kind) => [kind, z.string().optional()])))
  .strict()
  .superRefine((value, ctx) => {
    for (const kind of KINDS) {
      const text = value[kind];
      if (text !== undefined && autoTextProblem(kind, text) !== null)
        ctx.addIssue({ code: 'custom', path: [kind], message: autoTextProblem(kind, text) ?? '' });
    }
  });
export type AutoMessages = Partial<Record<AutoMessageKind, string>>;

/** A stored value that no longer validates is ignored: the default goes out. */
export function readAutoMessages(raw: unknown): AutoMessages {
  const result = autoMessagesSchema.safeParse(raw);
  return result.success ? result.data : {};
}

export type AutoMessageValues = Partial<Record<AutoPlaceholder, string | null | undefined>>;

export interface AutoMessageInput {
  kind: AutoMessageKind;
  /** The tenant's own text, if any. */
  custom?: string | null | undefined;
  values: AutoMessageValues;
  /** Quick-reply buttons carry the answer, so the "how to answer" line is left out. */
  buttons?: boolean;
}

/** An empty or blank value uses the fallback; a name this message does not know becomes nothing. */
export function autoMessageValue(key: string, values: AutoMessageValues): string {
  if (!(key in FALLBACK)) return '';
  const name = key as AutoPlaceholder;
  const value = values[name]?.trim() ?? '';
  return value.length === 0 ? FALLBACK[name] : value;
}

/** The text a patient reads: own text or default, values filled, system lines appended. */
export function renderAutoMessage(input: AutoMessageInput): string {
  const { kind, values } = input;
  const own = input.custom?.trim() ?? '';
  const template = own.length === 0 ? AUTO_MESSAGE_DEFAULTS[kind] : own;
  const body = template.replace(BRACES, (_, key: string) => autoMessageValue(key, values));
  const tail: string[] = [];
  if (WITH_ANSWER_LINE.has(kind) && !input.buttons) tail.push(ANSWER_LINE);
  if (WITH_OPT_OUT.has(kind)) tail.push(OPT_OUT_LINE);
  return [body, ...tail].join('\n\n');
}
