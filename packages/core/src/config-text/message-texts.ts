import { LEAD_FOLLOW_UP_MAX_TEXT } from '../growth/lead-follow-up.ts';
import { hasTimeOrPrice, RECOVERY_MAX_TEXT, RecoveryReason } from '../recovery/recovery.ts';
import { AutoMessageKind, autoTextProblem } from '../reminders/auto-messages.ts';
import { TemplateKind } from '../reminders/template-kinds.ts';
import { digitsBacked } from './numbers.ts';
import type { ApiRequest } from './requests.ts';
import { put } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';

// H-277: the texts the assistant sends by itself, editable in the chat with the rules of their
// screens (Mensagens automáticas). An empty text goes back to the default, or stops the message
// where nothing goes out without a text the owner approved (H-44, H-130).

const LEAD = 'lead';
const RECOVERY = 'recovery_';
const recoveryKey = <R extends RecoveryReason>(reason: R): `recovery_${R}` =>
  `${RECOVERY}${reason}`;

export const MESSAGE_TITLE = {
  [AutoMessageKind.confirmation]: 'Mensagem de agendamento confirmado',
  [AutoMessageKind.reminder]: 'Mensagem de lembrete',
  [AutoMessageKind.riskReminder]: 'Lembrete reforçado',
  [AutoMessageKind.reminderNear]: 'Lembrete perto da hora',
  [AutoMessageKind.returnAlert]: 'Mensagem para a pessoa voltar',
  [AutoMessageKind.satisfaction]: 'Pergunta de como foi o atendimento',
  [AutoMessageKind.noShow]: 'Mensagem depois de uma falta',
  [AutoMessageKind.reviewRequest]: 'Pedido de avaliação',
  [AutoMessageKind.waitlistOffer]: 'Vaga da lista de espera',
  [AutoMessageKind.anamnesisLink]: 'Convite para responder a anamnese',
  [AutoMessageKind.confirmationReturning]: 'Agendamento confirmado, para quem já é cliente',
  [AutoMessageKind.reminderReturning]: 'Lembrete, para quem já é cliente',
  [AutoMessageKind.riskReminderReturning]: 'Lembrete reforçado, para quem já é cliente',
  [AutoMessageKind.reminderNearReturning]: 'Lembrete perto da hora, para quem já é cliente',
  [LEAD]: 'Mensagem para quem não marcou',
  [recoveryKey(RecoveryReason.askedPrice)]: 'Para quem perguntou o preço e sumiu',
  [recoveryKey(RecoveryReason.slotsNotChosen)]: 'Para quem viu horários e não escolheu',
  [recoveryKey(RecoveryReason.bookingUnfinished)]: 'Para quem quase marcou',
  [recoveryKey(RecoveryReason.cancelled)]: 'Para quem cancelou',
  [recoveryKey(RecoveryReason.noShow)]: 'Para quem faltou',
  [recoveryKey(RecoveryReason.packageFinished)]: 'Para quem terminou o pacote',
} as const;
export type MessageKey = keyof typeof MESSAGE_TITLE;
export const MESSAGE_KEYS = Object.keys(MESSAGE_TITLE) as MessageKey[];

/** H-288: the versions Meta approves, only on the official WhatsApp (official-texts.ts). */
const OFFICIAL = 'official_';
export const officialKey = <K extends TemplateKind>(kind: K): `official_${K}` =>
  `${OFFICIAL}${kind}`;
export type OfficialKey = `official_${TemplateKind}`;
export type AnyMessageKey = MessageKey | OfficialKey;
export const OFFICIAL_KEYS: OfficialKey[] = Object.values(TemplateKind).map(officialKey);
export const officialKind = (key: AnyMessageKey): TemplateKind | undefined =>
  Object.values(TemplateKind).find((kind) => officialKey(kind) === key);

/** H-290: it only exists in the version Meta approves. */
const REACTIVATION_TITLE = 'Convite para reativar clientes';
export function messageTitle(key: AnyMessageKey): string {
  const kind = officialKind(key);
  if (kind === TemplateKind.reactivation) return REACTIVATION_TITLE;
  return kind
    ? `${MESSAGE_TITLE[kind]}, versão oficial do WhatsApp`
    : MESSAGE_TITLE[key as MessageKey];
}
const REVIEW = ' (vale depois que a Meta aprovar)';
export const messageNote = (key: AnyMessageKey): string => (officialKind(key) ? REVIEW : '');

const AUTO_KINDS = Object.values(AutoMessageKind);
const autoKind = (key: AnyMessageKey) => AUTO_KINDS.find((kind) => kind === key);
const reasonOf = (key: AnyMessageKey) =>
  Object.values(RecoveryReason).find((reason) => recoveryKey(reason) === key);

export function messageAccepts(key: MessageKey, value: string, text: string): boolean {
  // The generic lead text cannot be erased, only its feature turned off.
  if (!value) return key !== LEAD;
  if (!digitsBacked(value, text)) return false;
  const kind = autoKind(key);
  if (kind) return autoTextProblem(kind, value) === null;
  if (reasonOf(key)) return value.length <= RECOVERY_MAX_TEXT && !hasTimeOrPrice(value);
  return value.length <= LEAD_FOLLOW_UP_MAX_TEXT;
}

const NOT_SENT = 'não envia';
const textOf = (key: AnyMessageKey, { messages }: ConfigState) =>
  messages.texts.find((one) => one.key === key);

/** What goes out now: the owner's text, or the default where the default goes out by itself. */
export function messageNow(key: AnyMessageKey, state: ConfigState): string {
  const found = textOf(key, state);
  return found?.custom ?? messageCleared(key, state);
}

/** What goes out once the owner's text is erased. */
export function messageCleared(key: AnyMessageKey, state: ConfigState): string {
  return (autoKind(key) ?? officialKind(key)) ? (textOf(key, state)?.defaultText ?? '') : NOT_SENT;
}

export function messageRequest(key: AnyMessageKey, value: string, state: ConfigState): ApiRequest {
  const text = value || null;
  const official = officialKind(key);
  if (official) return put('/api/notifications/message-templates', { kind: official, text });
  const kind = autoKind(key);
  if (kind) return put('/api/notifications/auto-messages', { kind, text });
  const reason = reasonOf(key);
  if (reason) return put('/api/growth/recovery', { reason, text });
  return put('/api/growth/lead-follow-up', { days: state.messages.leadFollowUp.days, text: value });
}
