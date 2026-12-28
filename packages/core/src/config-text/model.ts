import * as z from 'zod';
import {
  ChangeKind,
  MAX_CHANGES,
  PlaceField,
  ProfileField,
  ToneField,
  type Change,
} from './change.ts';
import { isClientChange, type ClientKind } from './change-client.ts';
import { isTalkChange, type TalkKind } from './change-talk.ts';
import { isVisitChange, type VisitKind } from './change-visit.ts';
import { lookSchema, withLookBlanks } from './visit-look.ts';
import { nearVisits, place, serviceAdd, tone } from './model-extra.ts';
import { ACCOUNT_BUILDERS, accountFields } from './model-account.ts';
import { whose } from './whose.ts';
import { ConfigScreen } from './screens.ts';
import { digitsBacked, minutesInText, priceInText } from './numbers.ts';
import type { ConfigState } from './state.ts';
import { windowsAreValid } from './windows.ts';

// What the model returns and how the code accepts it. Every number must be backed by the owner's
// own words, every id by the owner's own lists, and any doubt means nothing is proposed. The owner still sees and approves each change.

const LAST_WEEKDAY = 6;
const MAX_NOTICE_MINUTES = 10_080;
const TIME_NOTE = 'HH:MM, 24 h';
const DAY_NOTE = 'AAAA-MM-DD';

/** Every field present and nullable: the strict structured-output mode of the providers. */
const rawChange = z.object({
  kind: z.enum(Object.values(ChangeKind)),
  weekday: z.int().min(0).max(LAST_WEEKDAY).nullable().describe('0 = domingo ... 6 = sábado'),
  windows: z
    .array(z.object({ start: z.string().describe(TIME_NOTE), end: z.string().describe(TIME_NOTE) }))
    .nullable()
    .describe(
      'availability e date_hours: as faixas NOVAS; em availability, lista vazia fecha o dia',
    ),
  serviceId: z
    .string()
    .nullable()
    .describe('service, service_detail, discount_add: o id exato da lista de serviços'),
  priceCents: z.int().nullable().describe('preço ou desconto fixo, em centavos'),
  durationMinutes: z.int().nullable(),
  fromDay: z
    .string()
    .nullable()
    .describe(`${DAY_NOTE}; visit_*: o dia em que o atendimento está hoje, só se ele disse`),
  toDay: z
    .string()
    .nullable()
    .describe(
      `time_off: último dia, incluído; visit_book, visit_move: o dia NOVO; charge_add: o vencimento (${DAY_NOTE})`,
    ),
  fromTime: z.string().nullable().describe(`${TIME_NOTE}; visit_*: a hora atual, só se ele disse`),
  toTime: z.string().nullable().describe(`${TIME_NOTE}; visit_book, visit_move: a hora NOVA`),
  reason: z.string().nullable().describe('time_off: o motivo; charge_add: do que é a cobrança'),
  knowledgeId: z
    .string()
    .nullable()
    .describe(
      'faq_edit: o id exato da lista de perguntas; faq_add: o id da pergunta sem resposta que ela resolve, senão null',
    ),
  question: z.string().nullable(),
  answer: z.string().nullable(),
  profileField: z.enum(Object.values(ProfileField)).nullable(),
  profileValue: z.string().nullable(),
  serviceName: z
    .string()
    .nullable()
    .describe(
      'service_add, package_add, place_add: o nome do que é novo; client_package: o nome do pacote',
    ),
  placeField: z.enum(Object.values(PlaceField)).nullable(),
  placeValue: z.string().nullable(),
  enabled: z
    .boolean()
    .nullable()
    .describe(
      'near_visits, feature, on_request: true liga, false desliga; client_mark: true já é cliente; client_package: true já pagou; client_session: true usou, false devolve; visit_mark: true veio, false faltou; talk_take: true só se é contato pessoal',
    ),
  toneField: z.enum(Object.values(ToneField)).nullable(),
  toneValue: z.string().nullable(),
  ...accountFields,
});

export type Raw = z.infer<typeof rawChange>;

export interface Ctx {
  text: string;
  state: ConfigState;
}

function availability(raw: Raw, { state }: Ctx): Change | null {
  const agenda = whose(raw, state);
  if (!agenda || raw.weekday === null || raw.windows === null) return null;
  if (!windowsAreValid(raw.windows)) return null;
  return { kind: ChangeKind.availability, weekday: raw.weekday, windows: raw.windows, ...agenda };
}

function service(raw: Raw, { text, state }: Ctx): Change | null {
  if (!state.services.some((one) => one.id === raw.serviceId) || !raw.serviceId) return null;
  const priceOk = raw.priceCents === null || priceInText(raw.priceCents, text);
  const minutesOk = raw.durationMinutes === null || minutesInText(raw.durationMinutes, text);
  const any = raw.priceCents !== null || raw.durationMinutes !== null;
  if (!priceOk || !minutesOk || !any) return null;
  return {
    kind: ChangeKind.service,
    serviceId: raw.serviceId,
    ...(raw.priceCents === null ? {} : { priceCents: raw.priceCents }),
    ...(raw.durationMinutes === null ? {} : { durationMinutes: raw.durationMinutes }),
  };
}

function timeOff(raw: Raw, { state }: Ctx): Change | null {
  const { fromDay, toDay, fromTime, toTime } = raw;
  const agenda = whose(raw, state);
  if (!agenda) return null;
  if (!fromDay || !toDay || toDay < fromDay || fromDay < state.today) return null;
  if ((fromTime === null) !== (toTime === null)) return null;
  return {
    kind: ChangeKind.timeOff,
    fromDay,
    toDay,
    ...(fromTime && toTime ? { fromTime, toTime } : {}),
    ...(raw.reason ? { reason: raw.reason } : {}),
    ...agenda,
  };
}

/** Only the question changes: the model asks for it as an answer now and then (H-288). */
function faqQuestion({ kind, knowledgeId, question, answer }: Raw, { text, state }: Ctx) {
  const known = state.knowledge.find((item) => item.id === knowledgeId);
  if (kind !== ChangeKind.faqEdit || !known || !question || question === known.question)
    return null;
  const kept = !answer || answer === known.answer;
  return kept && digitsBacked(question, text)
    ? ({ kind: ChangeKind.edit, field: 'faqQuestion', target: known.id, value: question } as const)
    : null;
}

function faq(raw: Raw, ctx: Ctx): Change | null {
  const { text, state } = ctx;
  const renamed = faqQuestion(raw, ctx);
  if (renamed) return renamed;
  if (!raw.answer || !digitsBacked(raw.answer, text)) return null;
  if (raw.kind === ChangeKind.faqAdd) {
    if (!raw.question) return null;
    const pending = state.unanswered.find((one) => one.id === raw.knowledgeId);
    const { question, answer } = raw;
    return { kind: raw.kind, question, answer, ...(pending ? { pendingIds: pending.ids } : {}) };
  }
  // The answer it already has is no change: better to ask again than a card that does nothing.
  const known = state.knowledge.some(
    ({ id, answer }) => id === raw.knowledgeId && answer !== raw.answer,
  );
  return known && raw.knowledgeId
    ? { kind: ChangeKind.faqEdit, knowledgeId: raw.knowledgeId, answer: raw.answer }
    : null;
}

function profile(raw: Raw, { text }: Ctx): Change | null {
  const { profileField: field, profileValue: value } = raw;
  if (!field || !value) return null;
  if (field === ProfileField.name)
    return text.toLowerCase().includes(value.toLowerCase())
      ? { kind: ChangeKind.profile, field, value }
      : null;
  const minutes = Number(value);
  const ok = Number.isInteger(minutes) && minutes <= MAX_NOTICE_MINUTES;
  return ok && minutesInText(minutes, text) ? { kind: ChangeKind.profile, field, value } : null;
}

/** Found by name, one change to many: client-changes.ts, visit-changes.ts, talk-changes.ts. */
type BuiltKind = Exclude<ChangeKind, ClientKind | VisitKind | TalkKind>;
const foundByName = (raw: Raw) => isClientChange(raw) || isVisitChange(raw) || isTalkChange(raw);
const BUILDERS: Record<BuiltKind, (raw: Raw, ctx: Ctx) => Change | null> = {
  [ChangeKind.availability]: availability,
  [ChangeKind.service]: service,
  [ChangeKind.timeOff]: timeOff,
  [ChangeKind.faqAdd]: faq,
  [ChangeKind.faqEdit]: faq,
  [ChangeKind.profile]: profile,
  [ChangeKind.serviceAdd]: serviceAdd,
  [ChangeKind.place]: place,
  [ChangeKind.nearVisits]: nearVisits,
  [ChangeKind.tone]: tone,
  ...ACCOUNT_BUILDERS,
};

/** A field left out reads as null: the fallback model skips one now and then (H-277). */
const NO_FIELDS = Object.fromEntries(Object.keys(rawChange.shape).map((key) => [key, null]));
const withBlanks = (raw: unknown): unknown =>
  raw instanceof Object ? Object.assign({}, NO_FIELDS, raw) : raw;

/** H-276: one answer of the settings chat. */
export const chatTurnSchema = z.object({
  reply: z.string().describe('o que o chat diz ao profissional, em português do Brasil'),
  changes: z
    .array(z.preprocess(withBlanks, rawChange))
    .describe('vazio quando só responde ou ainda falta um dado'),
  look: z.preprocess(withLookBlanks, lookSchema),
  screens: z
    .array(z.enum(Object.values(ConfigScreen)))
    .describe('telas para abrir, só quando o pedido se resolve nelas'),
});
export type ChatTurn = z.infer<typeof chatTurnSchema>;

/** The accepted changes, or null when there is none, too many or any of them fails a check. */
export function acceptChanges(changes: readonly Raw[], ctx: Ctx): Change[] | null {
  if (changes.length === 0 || changes.length > MAX_CHANGES) return null;
  const built = changes.map((raw) =>
    foundByName(raw) ? null : BUILDERS[raw.kind as BuiltKind](raw, ctx),
  );
  return built.every((change) => change !== null) ? built : null;
}
