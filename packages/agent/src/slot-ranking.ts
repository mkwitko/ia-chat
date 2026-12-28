import {
  besideVisits,
  hasPreference,
  MAX_OPTIONS,
  pickPreferred,
  toLocalIso,
  type NearSlot,
} from '@app/core';
import type { Tx } from '@app/db';
import { conversationPreferences } from './preferences.ts';

// Which of the free slots `consultar_horarios` shows, at most MAX_OPTIONS.

const NO_REASON = 'Não explique o motivo nem fale de outros atendimentos.';
/** H-274: one visit after the other is worth more to the professional than visits spread apart. */
const NEAR_FIRST = `Se a hora que a pessoa pediu ou escolheu está nas opções, é essa que vale. Senão, ofereça primeiro só as com oferecer_primeiro; as outras, só se ela não puder nessas. ${NO_REASON}`;
/** The times come first (H-100, proactivity) and the question goes in the same message. */
const ASK_TURN = `Cite estes horários e, na mesma mensagem, pergunte qual dia e turno é melhor para a pessoa (manhã ou tarde, começo ou fim); com a resposta, consulte de novo com periodo. ${NO_REASON}`;

const TIME_START = 11;
const TIME_END = 16;
/** How many days of the exact time asked for are shown. */
const MAX_ASKED = 3;

interface TurnQuery {
  periodo?: string | undefined;
  horario_pedido?: string | undefined;
  apenas_esse_dia?: boolean | undefined;
}

export interface RankQuery {
  conversationId: string;
  timezone: string;
  now: Date;
  query: TurnQuery;
}

export interface Ranked<T> {
  slot: T;
  /** What the model reads next to the time. */
  flags: { horario_pedido?: true; oferecer_primeiro?: true; preferido?: boolean };
}

/**
 * The time asked for, then the times beside a visit (H-274), then the others. H-80: within each,
 * the client's saved preferences rank the slots (a period asked now wins over the saved one);
 * `preferido` is left out when the client has none.
 */
export async function rankForClient<T extends NearSlot>(
  tx: Tx,
  { conversationId, timezone, query, now }: RankQuery,
  slots: readonly T[],
): Promise<Ranked<T>[]> {
  const saved = await conversationPreferences(tx, { conversationId, now });
  const preference = query.periodo ? { weekdays: saved.weekdays } : saved;
  const pick = (from: readonly T[], max: number, flag: Ranked<T>['flags']): Ranked<T>[] =>
    pickPreferred(from, preference, { timezone, max }).map(({ slot, preferred }) => ({
      slot,
      flags: { ...flag, ...(hasPreference(preference) ? { preferido: preferred } : {}) },
    }));
  const asked = slots.filter((slot) => timeOf(slot.start, timezone) === query.horario_pedido);
  const near = besideVisits(slots, timezone).filter((slot) => !asked.includes(slot));
  // Over several days only the times beside a visit are shown, unless there is none.
  const fill = query.apenas_esse_dia === true || near.length === 0;
  const others = fill ? slots.filter((slot) => !near.includes(slot) && !asked.includes(slot)) : [];
  const first = pick(asked, MAX_ASKED, { horario_pedido: true });
  const second = pick(near, MAX_OPTIONS - first.length, { oferecer_primeiro: true });
  const rest = pick(others, MAX_OPTIONS - first.length - second.length, {});
  return [...first, ...second, ...rest].toSorted(
    (a, b) => a.slot.start.getTime() - b.slot.start.getTime(),
  );
}

const timeOf = (start: Date, timezone: string): string =>
  toLocalIso(start, timezone).slice(TIME_START, TIME_END);

/** How to offer them, when the professional joins visits together (H-274). */
export function nearNote(
  ranked: readonly Ranked<NearSlot>[],
  query: TurnQuery,
): { instrucao?: string } {
  if (!ranked.some(({ flags }) => flags.oferecer_primeiro)) return {};
  const open = !query.apenas_esse_dia && !query.periodo && !query.horario_pedido;
  return { instrucao: open ? ASK_TURN : NEAR_FIRST };
}
