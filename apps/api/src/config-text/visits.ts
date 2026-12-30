import {
  bookedLists,
  freeList,
  localMoment,
  LookAt,
  lookDays,
  settle,
  visitPlans,
  waitlistList,
  type ChatList,
  type ChatTurn,
  type ConfigState,
  type FreeTime,
  type Look,
  type VisitChange,
} from '@app/core';
import type { ApiCaller } from './caller.ts';

// H-287: the agenda in the settings chat. The free times come from the same route the panel's
// booking form reads, so a time that is not free never reaches a card.

export interface FreeQuery {
  day: string;
  serviceId: string;
  professionalId?: string | undefined;
}
export type FreeTimes = (query: FreeQuery) => Promise<FreeTime[]>;

const SLOTS = '/api/agenda/slots';

/** Google out of reach answers without `slots`: nothing is offered (A-13). */
export const freeTimesOf =
  (caller: ApiCaller, timezone: string): FreeTimes =>
  async ({ day, serviceId, professionalId }) => {
    const query = { day, serviceId, ...(professionalId ? { professionalId } : {}) };
    const answer = (await caller.get(`${SLOTS}?${String(new URLSearchParams(query))}`)) as {
      slots?: { startsAt: string; professionalId: string }[];
    };
    return (answer.slots ?? []).map((slot) => ({
      startsAt: slot.startsAt,
      professionalId: slot.professionalId,
      time: localMoment(slot.startsAt, timezone).time,
    }));
  };

interface VisitCtx {
  state: ConfigState;
  text: string;
  free: FreeTimes;
}

/** The changes ready for the card and what the owner must know about the others. */
export async function visitChanges(raws: ChatTurn['changes'], { state, text, free }: VisitCtx) {
  const settled = await Promise.all(
    visitPlans(raws, { state, text }).map(async (one) =>
      'want' in one ? settle(one.want, await free(one.want)) : one,
    ),
  );
  const changes: VisitChange[] = settled.flatMap((one) => ('change' in one ? [one.change] : []));
  const notes = settled.flatMap((one) => ('note' in one ? [one.note] : []));
  return { changes, notes: [...new Set(notes)] };
}

const WHICH_SERVICE = 'De qual serviço você quer ver os horários livres?';

/** What the owner asked to see of the agenda. */
export async function lookUp(
  look: Look | null,
  { state, free }: Pick<VisitCtx, 'state' | 'free'>,
): Promise<{ lists: ChatList[]; notes: string[] }> {
  if (!look) return { lists: [], notes: [] };
  if (look.at === LookAt.waitlist) return { lists: [waitlistList(state)], notes: [] };
  const days = lookDays(look);
  if (look.at === LookAt.booked) return { lists: bookedLists(days, state), notes: [] };
  const [only, another] = state.services;
  const service =
    state.services.find(({ id }) => id === look.serviceId) ?? (another ? undefined : only);
  if (!service) return { lists: [], notes: [WHICH_SERVICE] };
  const times = await Promise.all(
    days.map(async (day) => freeList(day, await free({ day, serviceId: service.id }))),
  );
  return { lists: times, notes: [] };
}
