import * as z from 'zod';
import {
  ChangeKind,
  MAX_CHANGES,
  PlaceField,
  ProfileField,
  ToneField,
  type Change,
} from './change.ts';
import { nearVisits, place, serviceAdd, tone } from './model-extra.ts';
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
    .describe('availability: as faixas NOVAS desse dia da semana; lista vazia fecha o dia'),
  serviceId: z.string().nullable().describe('service: o id exato da lista de serviços'),
  priceCents: z.int().nullable().describe('service: novo preço em centavos'),
  durationMinutes: z.int().nullable(),
  fromDay: z.string().nullable().describe(DAY_NOTE),
  toDay: z.string().nullable().describe(`time_off: último dia, incluído (${DAY_NOTE})`),
  fromTime: z.string().nullable().describe(TIME_NOTE),
  toTime: z.string().nullable().describe(TIME_NOTE),
  reason: z.string().nullable(),
  knowledgeId: z.string().nullable().describe('faq_edit: o id exato da lista de perguntas'),
  question: z.string().nullable(),
  answer: z.string().nullable(),
  profileField: z.enum(Object.values(ProfileField)).nullable(),
  profileValue: z.string().nullable(),
  serviceName: z.string().nullable().describe('service_add: o nome do serviço novo'),
  placeField: z.enum(Object.values(PlaceField)).nullable(),
  placeValue: z.string().nullable(),
  enabled: z.boolean().nullable().describe('near_visits: true liga, false desliga'),
  toneField: z.enum(Object.values(ToneField)).nullable(),
  toneValue: z.string().nullable(),
});

export type Raw = z.infer<typeof rawChange>;

export interface Ctx {
  text: string;
  state: ConfigState;
}

function availability(raw: Raw): Change | null {
  if (raw.weekday === null || raw.windows === null) return null;
  if (!windowsAreValid(raw.windows)) return null;
  return { kind: ChangeKind.availability, weekday: raw.weekday, windows: raw.windows };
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
  if (!fromDay || !toDay || toDay < fromDay || fromDay < state.today) return null;
  if ((fromTime === null) !== (toTime === null)) return null;
  return {
    kind: ChangeKind.timeOff,
    fromDay,
    toDay,
    ...(fromTime && toTime ? { fromTime, toTime } : {}),
    ...(raw.reason ? { reason: raw.reason } : {}),
  };
}

function faq(raw: Raw, { text, state }: Ctx): Change | null {
  if (!raw.answer || !digitsBacked(raw.answer, text)) return null;
  if (raw.kind === ChangeKind.faqAdd)
    return raw.question
      ? { kind: ChangeKind.faqAdd, question: raw.question, answer: raw.answer }
      : null;
  const known = state.knowledge.some((item) => item.id === raw.knowledgeId);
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

const BUILDERS: Record<ChangeKind, (raw: Raw, ctx: Ctx) => Change | null> = {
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
};

/** H-276: one answer of the settings chat. */
export const chatTurnSchema = z.object({
  reply: z.string().describe('o que o chat diz ao profissional, em português do Brasil'),
  changes: z.array(rawChange).describe('vazio quando só responde ou ainda falta um dado'),
  screens: z
    .array(z.enum(Object.values(ConfigScreen)))
    .describe('telas para abrir, só quando o pedido se resolve nelas'),
});
export type ChatTurn = z.infer<typeof chatTurnSchema>;

/** The accepted changes, or null when there is none, too many or any of them fails a check. */
export function acceptChanges(changes: readonly Raw[], ctx: Ctx): Change[] | null {
  if (changes.length === 0 || changes.length > MAX_CHANGES) return null;
  const built = changes.map((raw) => BUILDERS[raw.kind](raw, ctx));
  return built.every((change) => change !== null) ? built : null;
}
