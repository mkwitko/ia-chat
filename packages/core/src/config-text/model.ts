import * as z from 'zod';
import { ChangeKind, ProfileField, type Change } from './change.ts';
import { numberInText, numbersIn, priceInText } from './numbers.ts';
import type { ConfigState } from './state.ts';
import { windowsAreValid } from './windows.ts';

// What the model returns and how the code accepts it. The model only reads the owner's sentence;
// every number must be backed by that sentence, every id by the owner's own lists, and any doubt
// becomes "não entendi" (nothing is proposed). The owner still sees and approves each change.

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
});

export const modelProposalSchema = z.object({
  changes: z.array(rawChange),
  unsupported: z.boolean().describe('true se o pedido não cabe nos tipos acima ou é ambíguo'),
});
export type ModelProposal = z.infer<typeof modelProposalSchema>;
type Raw = z.infer<typeof rawChange>;

interface Ctx {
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
  const minutesOk = raw.durationMinutes === null || numberInText(raw.durationMinutes, text);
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

/** Digits in a written answer must come from the owner's sentence (the model never invents a price or time). */
const digitsBacked = (answer: string, text: string): boolean => {
  const known = numbersIn(text);
  return [...numbersIn(answer)].every((value) => known.has(value));
};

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
  return ok && numberInText(minutes, text) ? { kind: ChangeKind.profile, field, value } : null;
}

const BUILDERS: Record<ChangeKind, (raw: Raw, ctx: Ctx) => Change | null> = {
  [ChangeKind.availability]: availability,
  [ChangeKind.service]: service,
  [ChangeKind.timeOff]: timeOff,
  [ChangeKind.faqAdd]: faq,
  [ChangeKind.faqEdit]: faq,
  [ChangeKind.profile]: profile,
};

/** The accepted changes, or null ("não entendi") when the model gave up or any change fails a check. */
export function acceptChanges(proposal: ModelProposal, ctx: Ctx): Change[] | null {
  if (proposal.unsupported || proposal.changes.length === 0) return null;
  const built = proposal.changes.map((raw) => BUILDERS[raw.kind](raw, ctx));
  return built.every((change) => change !== null) ? built : null;
}
