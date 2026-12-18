import {
  MAX_OPTIONS,
  MINUTES_PER_DAY,
  MS_PER_MINUTE,
  hasPreference,
  localParts,
  type Interval,
  pickPreferred,
  zonedToUtc,
} from '@app/core';
import {
  AgendaFailure,
  dayOnRequest,
  loadScope,
  performersOf,
  recordOffers,
  slotsAcross,
  vacationReturn,
  withTenantReadOnly,
  type Calendars,
  type Tx,
} from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import {
  calendarOf,
  handedOver,
  findService,
  needsProfessional,
  professionalArg,
  serviceMissing,
  slotOutput,
  vacationOutput,
  wantedProfessional,
  type OfferContext,
} from './agenda-support.ts';
import { moreOnTheDay } from './availability-day.ts';
import { conversationPreferences } from './preferences.ts';
import { visitGate } from './first-visit-gate.ts';

const Period = { morning: 'manha', afternoon: 'tarde', evening: 'noite' } as const;
const NOON_MINUTE = 720;
const EVENING_MINUTE = 1_080;
const SEARCH_DAYS = 14;
const ONE_DAY = 1;

/** `record: false` (simulator) searches without leaving offered slots behind. */
export function availabilityTool(context: OfferContext, record = true) {
  return tool({
    description:
      'Consulta horários livres de um serviço (até 6 opções, espalhadas por até 14 dias: um dia pode ter mais horários livres que os que vieram). Para ver os horários de um dia só (a pessoa quer aquele dia, ou pede outro horário nele), use apenas_esse_dia; só diga que um dia não tem outro horário livre depois dessa consulta. Cada opção traz o `profissional`: diga o nome junto do horário (se você fala como o próprio profissional, não: "tenho às 9h"). Não reserva nada: proponha ao paciente e espere ele escolher. Se vier `sob_consulta` ou a instrução disser que o profissional combina o dia, não invente horário. Se vier `ferias`, o profissional está de férias: diga ao paciente a data de retorno exatamente como veio.',
    inputSchema: z.object({
      servico: z.string().min(1),
      a_partir_de: z.iso.date().describe('AAAA-MM-DD, no fuso do consultório'),
      periodo: z.enum(Object.values(Period)).optional(),
      apenas_esse_dia: z
        .boolean()
        .optional()
        .describe('true: só o dia de a_partir_de, com até 6 horários dele'),
      profissional: professionalArg,
    }),
    execute: (query) => offered(context, { record, query }),
  });
}

/**
 * An unreadable calendar offers nothing and hands the patient to the professional (A-13).
 * H-125: the search is a read-only transaction; the offers it made are recorded after it, in a
 * write of their own (the confirmation gate reads them in a later turn).
 */
async function offered(
  context: OfferContext,
  { record, query }: { record: boolean; query: AvailabilityQuery },
) {
  const calendar = await calendarOf(context);
  const offers: OfferRecord[] = [];
  try {
    const found = await withTenantReadOnly(context.db, context.tenantId, (tx) =>
      offerSlots(tx, { context, offers, calendar }, query),
    );
    if (record && offers.length)
      await context.db.withTenant(context.tenantId, async (tx) => {
        for (const offer of offers) await recordOffers(tx, offer);
      });
    return found;
  } catch (error) {
    if (!(error instanceof AgendaFailure) || !needsProfessional(error.code)) throw error;
    if (context.effects) context.effects.handoff = true;
    return handedOver(error.code);
  }
}

type OfferRecord = Parameters<typeof recordOffers>[1];

interface OfferRun {
  context: OfferContext;
  /** The offers this search made, recorded after the read-only search. */
  offers: OfferRecord[];
  calendar: Calendars | undefined;
}

interface AvailabilityQuery {
  servico: string;
  a_partir_de: string;
  periodo?: string | undefined;
  apenas_esse_dia?: boolean | undefined;
  profissional?: string | undefined;
}

/**
 * H-119 (lab horario-inexistente, so-interrogacao): a day with nothing free ("domingo 7h",
 * "sábado") ended the turn with no option; the next days come back instead, with the note.
 */
const DAY_FULL =
  'O dia pedido não tem horário livre. Diga isso e ofereça estas opções dos próximos dias, sem perguntar o serviço de novo.';

/** Spec 05: a day the professional arranges case by case offers no slot and is never invented. */
const ON_REQUEST =
  'O profissional combina esse dia caso a caso, por isso não há horário para oferecer. Diga isso, sem inventar horário. Se a pessoa quiser esse dia mesmo assim, use transferir_para_humano; senão ofereça estas opções de outros dias.';

async function offerSlots(tx: Tx, run: OfferRun, query: AvailabilityQuery) {
  const found = await offerSlotsOnce(tx, run, query);
  if (!query.apenas_esse_dia || !('opcoes' in found) || found.opcoes.length > 0) return found;
  const onRequest = await asksOnRequestDay(tx, query);
  const next = await offerSlotsOnce(tx, run, { ...query, apenas_esse_dia: false });
  const note = onRequest ? ON_REQUEST : DAY_FULL;
  if ('opcoes' in next && next.opcoes.length > 0) return { ...next, instrucao: note };
  return onRequest ? { ...found, sob_consulta: true, instrucao: ON_REQUEST } : found;
}

async function asksOnRequestDay(tx: Tx, query: AvailabilityQuery): Promise<boolean> {
  const wanted = await wantedProfessional(tx, query.profissional);
  if (!wanted.ok) return false;
  const [year = 0, month = 0, day = 0] = query.a_partir_de.split('-').map(Number);
  return dayOnRequest(tx, { professionalId: wanted.id, date: { year, month, day } });
}

async function offerSlotsOnce(tx: Tx, run: OfferRun, query: AvailabilityQuery) {
  const { conversationId, now } = run.context;
  const service = await findService(tx, query.servico);
  if (!service) return serviceMissing;
  const refusal = await visitGate(tx, { conversationId, serviceId: service.id });
  if (refusal) return refusal;
  const wanted = await wantedProfessional(tx, query.profissional);
  if (!wanted.ok) return wanted.refusal;
  const { timezone } = await loadScope(tx);
  const days = query.apenas_esse_dia ? ONE_DAY : SEARCH_DAYS;
  const window = searchWindow(query.a_partir_de, { timezone, now, days });
  const scope = { serviceId: service.id, professionalId: wanted.id };
  const slots = await slotsAcross(tx, {
    ...scope,
    ...window,
    timezone,
    durationMinutes: service.durationMinutes,
    calendar: run.calendar,
    now,
    forContactId: run.context.contactId,
  });
  const inPeriod = onePerTime(slots).filter((slot) =>
    periodMatches(slot.start, timezone, query.periodo),
  );
  const ranked = await rankForClient(tx, { conversationId, timezone, query, now }, inPeriod);
  const options = ranked.map((item) => item.slot);
  run.offers.push({ conversationId, serviceId: service.id, now, slots: options });
  const back = await soleVacation(tx, { ...scope, ...window });
  return {
    ...moreOnTheDay(inPeriod, options, { query, timezone }),
    opcoes: ranked.map(({ slot, preferred }) => ({
      ...slotOutput(slot, timezone),
      profissional: slot.professionalName,
      ...(preferred === undefined ? {} : { preferido: preferred }),
    })),
    ...(back ? vacationOutput(back, timezone) : {}),
  };
}

/** One option per time: with nobody named, the oldest free professional takes it. */
const onePerTime = <T extends Interval>(slots: readonly T[]): T[] =>
  slots.filter((slot, index) => slots[index - 1]?.start.getTime() !== slot.start.getTime());

/**
 * H-80: the client's saved preferences rank the slots (a period asked now wins over the saved
 * one); `preferred` is left out when the client has none.
 */
async function rankForClient<T extends Interval>(
  tx: Tx,
  {
    conversationId,
    timezone,
    query,
    now,
  }: { conversationId: string; timezone: string; query: AvailabilityQuery; now: Date },
  slots: readonly T[],
): Promise<{ slot: T; preferred?: boolean }[]> {
  const saved = await conversationPreferences(tx, { conversationId, now });
  const preference = query.periodo ? { weekdays: saved.weekdays } : saved;
  const ranked = pickPreferred(slots, preference, { timezone, max: MAX_OPTIONS });
  return hasPreference(preference) ? ranked : ranked.map(({ slot }) => ({ slot }));
}

interface WindowOptions {
  timezone: string;
  now: Date;
  days: number;
}

/** H-91: `days` from the local midnight of `day` (from now, if later); one day ends at midnight. */
function searchWindow(day: string, { timezone, now, days }: WindowOptions) {
  const [year = 0, month = 0, date = 0] = day.split('-').map(Number);
  const start = zonedToUtc({ year, month, day: date }, 0, timezone);
  const from = start > now ? start : now;
  const base = days === ONE_DAY ? start : from;
  return { from, to: new Date(base.getTime() + days * MINUTES_PER_DAY * MS_PER_MINUTE) };
}

/** RF-14 per professional: the notice only when one professional is in play (named or the only one). */
async function soleVacation(
  tx: Tx,
  query: { serviceId: string; professionalId: string | undefined; from: Date; to: Date },
) {
  const performers = await performersOf(tx, query);
  const [only] = performers;
  if (performers.length !== 1 || !only) return null;
  return vacationReturn(tx, { from: query.from, to: query.to, professionalId: only.id });
}

function periodMatches(start: Date, timezone: string, period: string | undefined): boolean {
  if (!period) return true;
  const { minuteOfDay } = localParts(start, timezone);
  if (period === Period.morning) return minuteOfDay < NOON_MINUTE;
  if (period === Period.afternoon)
    return minuteOfDay >= NOON_MINUTE && minuteOfDay < EVENING_MINUTE;
  return minuteOfDay >= EVENING_MINUTE;
}
