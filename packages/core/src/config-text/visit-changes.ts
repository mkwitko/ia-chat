import { MAX_CLIENTS } from './change.ts';
import {
  isVisitChange,
  VisitOutcome,
  type VisitChange,
  type VisitKind,
  type VisitPatient,
} from './change-visit.ts';
import { findClient, onlyPhoneIn, phoneSaid } from './client-find.ts';
import type { Ctx, Raw } from './model.ts';
import type { VisitRef } from './state.ts';
import { visitOf, visitsAt, type VisitsFound } from './visit-find.ts';
import { dayName } from './visit-words.ts';

// H-287: marcar, remarcar, cancelar, "compareceu" and "faltou". What needs a free time becomes a
// `want`: the caller reads the real agenda of that day and `settle` picks the time from it.

/** A free time as the agenda gives it. */
export interface FreeTime {
  startsAt: string;
  time: string;
  professionalId: string;
}
export interface Want {
  day: string;
  time: string | null;
  serviceId: string;
  professionalId: string | undefined;
  make: (free: FreeTime) => VisitChange;
}
type Planned = { change: VisitChange } | { note: string } | { want: Want };
type RawVisit = Raw & { kind: VisitKind };
type Plan = (raw: RawVisit, ctx: Ctx) => Planned[];

const PENDING: ReadonlySet<string> = new Set(['scheduled', 'confirmed']);
const PHONE_MARKS = /[\d()+-]+/g;
const MOST_TIMES = 12;
const note = (text: string): Planned[] => [{ note: text }];

const namesOf = ({ clients }: Raw): string[] =>
  (clients ?? []).map((name) => name.trim()).filter(Boolean);

/** Every appointment meant, each turned into its own line of the card. */
function each(
  raw: RawVisit,
  { ctx, visits }: { ctx: Ctx; visits: readonly VisitRef[] },
  make: (visit: VisitRef) => Planned,
): Planned[] {
  const names = namesOf(raw);
  const found: VisitsFound[] =
    names.length > 0
      ? names.map((said) => visitOf(said, raw, { ctx, visits }))
      : [visitsAt(raw, visits)];
  return found.flatMap((one) => ('note' in one ? [one] : one.visits.map(make)));
}

const ahead = ({ state }: Ctx): VisitRef[] =>
  state.visits.filter(({ started, status }) => !started && PENDING.has(status));

function serviceOf({ serviceId }: Raw, { state }: Ctx): string | null {
  const [only, another] = state.services;
  if (serviceId && state.services.some((one) => one.id === serviceId)) return serviceId;
  return only && !another ? only.id : null;
}

/** Someone without a file yet needs the phone, like in the panel's form. */
function patientOf(said: string, { newPhone }: Raw, ctx: Ctx): VisitPatient | { note: string } {
  const found = findClient(said, ctx);
  if ('doubt' in found) return { note: found.doubt };
  if ('client' in found) return { contactId: found.client.id };
  const name = said.replace(PHONE_MARKS, ' ').trim();
  const phone = newPhone && phoneSaid(newPhone, ctx.text) ? newPhone : onlyPhoneIn(ctx.text);
  if (name && phone) return { name, phone };
  return {
    note: `Não achei ${said} na sua lista de clientes. Se é a primeira vez, me diga o telefone com DDD.`,
  };
}

const book: Plan = (raw, ctx) => {
  const names = namesOf(raw);
  const serviceId = serviceOf(raw, ctx);
  const { toDay: day, toTime: time } = raw;
  if (names.length === 0) return note('Para quem é o horário? Me diga o nome ou o telefone.');
  if (!serviceId) return note('Qual serviço é?');
  if (!day || day < ctx.state.today) return note('Para que dia? Pode dizer a hora também.');
  const professionalId = ctx.state.professionals.find((one) => one.id === raw.professionalId)?.id;
  return names.map((said) => {
    const patient = patientOf(said, raw, ctx);
    if ('note' in patient) return patient;
    const make: Want['make'] = (free) => ({
      kind: 'visit_book',
      key: crypto.randomUUID(),
      patient,
      serviceId,
      professionalId: free.professionalId,
      startsAt: free.startsAt,
    });
    return { want: { day, time, serviceId, professionalId, make } };
  });
};

/** Without the new day, the same day; the professional stays the same, as in the panel. */
const move: Plan = (raw, ctx) => {
  if (!raw.toDay && !raw.toTime) return note('Para que dia e hora eu passo?');
  if (raw.toDay && raw.toDay < ctx.state.today) return note('Esse dia já passou. Qual o novo dia?');
  return each(raw, { ctx, visits: ahead(ctx) }, ({ id, day, serviceId, professionalId }) => ({
    want: {
      day: raw.toDay ?? day,
      time: raw.toTime,
      serviceId,
      professionalId,
      make: ({ startsAt }) => ({
        kind: 'visit_move',
        key: crypto.randomUUID(),
        appointmentId: id,
        startsAt,
      }),
    },
  }));
};

const cancel: Plan = (raw, ctx) =>
  each(raw, { ctx, visits: ahead(ctx) }, ({ id }) => ({
    change: { kind: 'visit_cancel', appointmentId: id },
  }));

/** The ones still without a mark come first; a mark already made can be corrected. */
const mark: Plan = (raw, ctx) => {
  if (raw.enabled === null) return note('A pessoa veio ou faltou?');
  const outcome = raw.enabled ? VisitOutcome.attended : VisitOutcome.noShow;
  const started = ctx.state.visits.filter((one) => one.started);
  const make = ({ id }: VisitRef): Planned => ({
    change: { kind: 'visit_mark', appointmentId: id, outcome },
  });
  const pending = each(
    raw,
    { ctx, visits: started.filter((one) => PENDING.has(one.status)) },
    make,
  );
  if (pending.some((one) => 'change' in one)) return pending;
  const marked = started.filter(({ status }) => !PENDING.has(status));
  return each(raw, { ctx, visits: marked }, make);
};

const leave: Plan = (raw, ctx) =>
  namesOf(raw).map((said) => {
    const found = findClient(said, ctx);
    if ('doubt' in found) return { note: found.doubt };
    const entry =
      'client' in found
        ? ctx.state.waitlist.find(({ contactId }) => contactId === found.client.id)
        : undefined;
    return entry
      ? { change: { kind: 'waitlist_leave', entryId: entry.id } }
      : { note: `${said} não está na lista de espera.` };
  });

const PLAN: Readonly<Record<VisitKind, Plan>> = {
  visit_book: book,
  visit_move: move,
  visit_cancel: cancel,
  visit_mark: mark,
  waitlist_leave: leave,
};

export const visitPlans = (raws: readonly Raw[], ctx: Ctx): Planned[] =>
  raws
    .filter(isVisitChange)
    .flatMap((raw) => PLAN[raw.kind](raw, ctx))
    .slice(0, MAX_CLIENTS);

export const timesText = (free: readonly FreeTime[]): string =>
  [...new Set(free.map(({ time }) => time))].slice(0, MOST_TIMES).join(', ');

/** The time asked, only if the agenda has it free; else what it has. */
export function settle(want: Want, free: readonly FreeTime[]): Exclude<Planned, { want: Want }> {
  const found = free.find(({ time }) => time === want.time);
  if (found) return { change: want.make(found) };
  const day = dayName(want.day);
  const lead = want.time ? `${want.time} não está livre em ${day}.` : '';
  const rest =
    free.length > 0
      ? `Horários livres em ${day}: ${timesText(free)}. Qual deles?`
      : `Não há horário livre em ${day}. Quer outro dia?`;
  return { note: [lead, rest].filter(Boolean).join(' ') };
}
