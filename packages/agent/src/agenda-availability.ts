import { MAX_OPTIONS, hasPreference, type Interval, pickPreferred } from '@app/core';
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
  forTwoArg,
  needsProfessional,
  peopleOf,
  professionalArg,
  serviceMissing,
  slotOutput,
  vacationOutput,
  wantedProfessional,
  type OfferContext,
} from './agenda-support.ts';
import { moreOnTheDay } from './availability-day.ts';
import {
  fullDayNote,
  NO_PAIR,
  ON_REQUEST,
  ONE_DAY,
  Period,
  periodMatches,
  searchWindow,
} from './availability-window.ts';
import { conversationPreferences } from './preferences.ts';
import { visitGate } from './first-visit-gate.ts';

const SEARCH_DAYS = 14;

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
      para_duas_pessoas: forTwoArg,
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
  para_duas_pessoas?: boolean | undefined;
  profissional?: string | undefined;
}

async function offerSlots(tx: Tx, run: OfferRun, query: AvailabilityQuery) {
  const found = await offerForPeople(tx, run, query);
  if (!query.apenas_esse_dia || !('opcoes' in found) || found.opcoes.length > 0) return found;
  const onRequest = await asksOnRequestDay(tx, query);
  const next = await offerForPeople(tx, run, { ...query, apenas_esse_dia: false });
  const note = onRequest ? ON_REQUEST : fullDayNote(query.para_duas_pessoas);
  if ('opcoes' in next && next.opcoes.length > 0) return { ...next, instrucao: note };
  return onRequest ? { ...found, sob_consulta: true, instrucao: ON_REQUEST } : found;
}

/** A couple with no pair of slots hears why, instead of "nothing free" (H-273). */
async function offerForPeople(tx: Tx, run: OfferRun, query: AvailabilityQuery) {
  const found = await offerSlotsOnce(tx, run, query);
  const none = 'opcoes' in found && found.opcoes.length === 0;
  return none && query.para_duas_pessoas ? { ...found, instrucao: NO_PAIR } : found;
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
  const people = peopleOf(query.para_duas_pessoas);
  const window = searchWindow(query.a_partir_de, { timezone, now, days });
  const scope = { serviceId: service.id, professionalId: wanted.id };
  const slots = await slotsAcross(tx, {
    ...scope,
    ...window,
    timezone,
    durationMinutes: service.durationMinutes,
    people,
    calendar: run.calendar,
    now,
    forContactId: run.context.contactId,
  });
  const inPeriod = onePerTime(slots).filter((slot) =>
    periodMatches(slot.start, timezone, query.periodo),
  );
  const ranked = await rankForClient(tx, { conversationId, timezone, query, now }, inPeriod);
  const options = ranked.map((item) => item.slot);
  run.offers.push({ conversationId, serviceId: service.id, now, slots: options, people });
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
