import { words } from '../agenda/name-match.ts';
import { findClient } from './client-find.ts';
import type { Ctx, Raw } from './model.ts';
import type { VisitRef } from './state.ts';
import { dayName, momentText } from './visit-words.ts';

// H-287: which appointments the owner means, by name, phone, day or time. More than one for the
// same person is a question; a whole day only when neither a name nor a time was said.

export type VisitsFound = { visits: VisitRef[] } | { note: string };
type Moment = Pick<Raw, 'fromDay' | 'fromTime'>;

const MOST_SHOWN = 5;
const at =
  ({ fromDay, fromTime }: Moment) =>
  (visit: VisitRef): boolean =>
    (!fromDay || visit.day === fromDay) && (!fromTime || visit.time === fromTime);

/** Also who comes in someone else's booking: "Ana (marcado por Carlos)". */
function visitsNamed(said: string, visits: readonly VisitRef[], ctx: Ctx): VisitsFound {
  const found = findClient(said, ctx);
  if ('doubt' in found) return { note: found.doubt };
  if ('client' in found)
    return { visits: visits.filter(({ contactId }) => contactId === found.client.id) };
  const wanted = words(said);
  const written = new Set(words(ctx.text));
  if (wanted.length === 0 || !wanted.every((word) => written.has(word))) return { visits: [] };
  return {
    visits: visits.filter(({ who }) => {
      const own = new Set(words(who));
      return wanted.every((word) => own.has(word));
    }),
  };
}

export function visitOf(said: string, raw: Moment, { ctx, visits }: Search): VisitsFound {
  const named = visitsNamed(said, visits, ctx);
  if ('note' in named) return named;
  const found = named.visits.filter(at(raw));
  if (found.length === 1) return { visits: found };
  if (found.length === 0) {
    const day = raw.fromDay ? ` em ${dayName(raw.fromDay)}` : '';
    return { note: `Não achei atendimento de ${said}${day}. Confira o nome ou o dia na Agenda.` };
  }
  const shown = found.slice(0, MOST_SHOWN).map(momentText).join('; ');
  return { note: `${said} tem mais de um atendimento: ${shown}. Qual deles?` };
}

export interface Search {
  ctx: Ctx;
  visits: readonly VisitRef[];
}

/** Nobody named: everyone of that day, or who is at that time. */
export function visitsAt(raw: Moment, visits: readonly VisitRef[]): VisitsFound {
  if (!raw.fromDay) return { note: 'De quem é o atendimento? Me diga o nome, ou o dia e a hora.' };
  const found = visits.filter(at(raw));
  if (found.length > 0) return { visits: found };
  const time = raw.fromTime ? ` às ${raw.fromTime}` : '';
  return { note: `Não achei atendimento em ${dayName(raw.fromDay)}${time}.` };
}
