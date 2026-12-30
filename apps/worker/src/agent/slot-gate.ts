import {
  confirmedSlot,
  failure,
  NOT_OFFERED_REFUSAL,
  ToolError,
  wantedProfessional,
} from '@app/agent';
import { timesIn } from '@app/ai';
import { toLocalIso } from '@app/core';
import { latestOffers } from '@app/db';
import * as z from 'zod';
import {
  ambiguousPick,
  dayOnlyReply,
  unseenPick,
  wantsWaitlist,
  type LocalSlot,
  type PickScene,
} from './slot-pick.ts';
import type { ToolContext } from './tools.ts';
import { joined, lastTurns, recentSaid, repliesBefore, turnMessages } from './turn-text.ts';

// The confirmation gate of `agendar` and `remarcar` (spec 04): the slot was offered in an earlier
// turn, the patient confirmed it, the named professional (if any) is the one it was offered with,
// and (H-141) the patient said which time of that day it is.

export const confirmed = z
  .boolean()
  .describe('true só se o paciente já confirmou de forma explícita este horário');
export const instant = z.iso
  .datetime({ offset: true })
  .describe(
    'Copie o início exatamente como veio de consultar_horarios, com o fuso da clínica (ex.: 2027-01-07T15:00:00-03:00). Não converta para UTC nem troque o fuso.',
  );

export const UNSEEN_PICK = {
  erro: 'horario_nao_mostrado',
  instrucao:
    'Nada foi agendado: esse horário não chegou à pessoa em nenhuma resposta. Consulte os horários e diga-os na resposta; só agende depois que ela escolher um que viu.',
} as const;

export const AMBIGUOUS_PICK = {
  erro: 'horario_ambiguo',
  instrucao:
    'Nada foi agendado: a pessoa não disse qual dos horários oferecidos nesse dia ela quer. Pergunte qual ela prefere; não escolha por ela.',
} as const;

export const WAITLIST_REQUESTED = {
  erro: 'pediu_lista_de_espera',
  instrucao:
    'Nada foi agendado: a pessoa pediu a lista de espera. Use a ferramenta da lista de espera; não agende.',
} as const;

export const DAY_ONLY = {
  erro: 'horario_nao_escolhido',
  instrucao:
    'Nada foi agendado: a pessoa confirmou só o dia, não o horário. Pergunte qual horário ela quer (ou ofereça os horários desse dia).',
} as const;

interface SlotChoice {
  serviceId: string;
  startsAt: Date;
  confirmado: boolean;
  profissional: string | undefined;
}

/** The first reason the patient's words do not accept this slot, if any (waitlist wins, then the
 * time never shown, then which of several times, then a day with no time). */
function pickRefusal(scene: PickScene) {
  if (wantsWaitlist(scene)) return WAITLIST_REQUESTED;
  if (unseenPick(scene)) return UNSEEN_PICK;
  if (ambiguousPick(scene)) return AMBIGUOUS_PICK;
  return dayOnlyReply(scene) ? DAY_ONLY : undefined;
}

/** H-297: an answer the rules could not read goes to Jev; the waitlist and an unseen time do not. */
async function refusalOf(context: ToolContext, scene: PickScene, startsAt: Date) {
  const refusal = pickRefusal(scene);
  if (refusal !== AMBIGUOUS_PICK && refusal !== DAY_ONLY) return refusal;
  const { slotChoice, timezone } = context;
  const { offer, turnText: answer } = scene;
  return (await slotChoice?.({ offer, answer, startsAt, timezone })) ? undefined : refusal;
}

/** Who serves the confirmed slot, or the refusal to hand back (unknown name, not confirmed). */
export async function gateOf(context: ToolContext, choice: SlotChoice) {
  const wanted = await context.db.withTenant(context.tenantId, (tx) =>
    wantedProfessional(tx, choice.profissional),
  );
  if (!wanted.ok) return { refusal: wanted.refusal };
  const gate = await confirmedSlot(context, {
    serviceId: choice.serviceId,
    startsAt: choice.startsAt,
    confirmed: choice.confirmado,
    professionalId: wanted.id,
  });
  if (!gate.ok) {
    return {
      refusal: gate.error === ToolError.notOffered ? NOT_OFFERED_REFUSAL : failure(gate.error),
    };
  }
  const scene = await pickScene(context, choice.startsAt);
  const refusal = scene && (await refusalOf(context, scene, choice.startsAt));
  if (refusal) return { refusal };
  return { professionalId: gate.professionalId, people: gate.people };
}

const DAY_END = 10;
const TIME_START = 11;
const TIME_END = 16;
/** This turn and the one before: where the person asked for the time and where they picked it. */
const PICK_TURNS = 2;

function localSlot(instant: Date, timezone: string): LocalSlot {
  const iso = toLocalIso(instant, timezone);
  return { day: iso.slice(0, DAY_END), time: iso.slice(TIME_START, TIME_END) };
}

/** What the person saw and said; none when the conversation has no messages (a tool test). */
async function pickScene(context: ToolContext, startsAt: Date): Promise<PickScene | undefined> {
  const { db, tenantId, conversationId, timezone } = context;
  const said = await recentSaid(context);
  // A turn always has its inbound message: no message at all means no conversation to read.
  if (said.length === 0) return undefined;
  const offers = await db.withTenant(tenantId, (tx) => latestOffers(tx, conversationId));
  const turn = turnMessages(said);
  const offer = repliesBefore(said, turn.length);
  const starts = offers.map((offer) => new Date(offer.startsAt)).sort((a, b) => +a - +b);
  return {
    pick: localSlot(startsAt, timezone),
    offered: starts.map((start) => localSlot(start, timezone)),
    patientText: joined(lastTurns(said, PICK_TURNS)),
    turnText: joined(turn),
    fromButton: turn.some((one) => one.button),
    offer,
    lastReplyTimes: timesIn(offer),
    replies: said
      .slice(0, said.length - turn.length)
      .filter((one) => !one.patient)
      .map((one) => one.text),
  };
}
