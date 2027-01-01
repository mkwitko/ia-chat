import {
  HANDOFF_ABSENCE,
  HANDOFF_AFTER_CANCEL_ASK,
  HANDOFF_BEFORE_MOVE,
  HANDOFF_OFFER_MOVE,
  HANDOFF_ON_ARRIVAL,
  HANDOFF_PAID,
  HANDOFF_SELLER,
  type HandoffGuard,
} from '@app/agent';
import { OUTSIDE_DEFAULT, OutsideAnswer, parseBusinessProfile } from '@app/core';
import { HandoffReason, listUpcoming, readOnly, type UpcomingView } from '@app/db';
import { isAbsenceReason } from './absence-tool.ts';
import { CANCEL_WORD } from './appointment-tools.ts';
import { saysArrived } from './arrival.ts';
import { saysPaid } from './payment-said.ts';
import type { ToolContext } from './tools.ts';
import { joined, plain, recentSaid, repliesBefore, turnMessages } from './turn-text.ts';

// What the assistant may not pass on to the professional yet (H-177, H-292, H-301, H-310).

/** H-292: a move handed off over the deadline; with another reason (no time suits) it may go. */
const MOVE_WORD = /remarc|reagend|troca|mudar|mudanca/;
const DEADLINE_WORD = /prazo|anteceden|\bhoras\b|politica/;
const PAY_WORD = /\bpag|\bpix\b|comprovante|transferencia/;

/**
 * H-177: a handoff whose reason is a cancellation while every upcoming appointment is still
 * inside the deadline is refused (H-164 only covered a `cancelar` that had been refused).
 */
export function cancelHandoffGuard(context: ToolContext): HandoffGuard {
  const { db, tenantId, contactId, now } = context;
  return async (motivo, reason) => {
    if (reason === HandoffReason.other_business && (await declinesSales(context))) {
      context.effects.sellerSentBack = true;
      return once(context, HANDOFF_SELLER);
    }
    const recent = await recentSaid(context);
    const turn = turnMessages(recent);
    const said = joined(turn);
    if (saysArrived(said)) return HANDOFF_ON_ARRIVAL;
    if (PAY_WORD.test(plain(motivo)) && saysPaid(said)) return once(context, HANDOFF_PAID);
    const kind = handoffKind(plain(motivo));
    if (!kind) return undefined;
    const upcoming = await listUpcoming(readOnly(db), { tenantId, contactId, now });
    const refusal = REFUSALS[kind](upcoming, now);
    if (refusal !== HANDOFF_OFFER_MOVE) return refusal;
    return refusesMove(said, repliesBefore(recent, turn.length))
      ? undefined
      : once(context, refusal);
  };
}

/** H-312: the clinic's choice for sellers and other companies. */
async function declinesSales({ db, tenantId }: ToolContext): Promise<boolean> {
  const { businessProfile } = await db.withTenant(tenantId, (tx) =>
    tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { businessProfile: true } }),
  );
  const { salesOffers = OUTSIDE_DEFAULT.salesOffers } = parseBusinessProfile(businessProfile);
  return salesOffers === OutsideAnswer.decline;
}

/** H-310: "não quero outro horário", "só cancelar", or a plain no to the times just offered. */
const NO_MOVE: readonly RegExp[] = [
  /\bnao (?:quero|vou querer|preciso|posso) (?:de )?(?:outr|remarc|troc|mudar)/,
  /\b(?:so|apenas|somente|prefiro) (?:quero )?(?:cancel|desmarc)/,
];

export const refusesMove = (said: string, before: string): boolean =>
  NO_MOVE.some((one) => one.test(plain(said))) ||
  (MOVE_WORD.test(plain(before)) && CANCEL_WORD.test(plain(said)));

/** Sent back once per turn: the model may still know why a person is needed. */
function once({ effects }: ToolContext, refusal: object): object | undefined {
  if (effects.handoffRechecked) return undefined;
  effects.handoffRechecked = true;
  return refusal;
}

const offerMove: Refusal = (upcoming, now) =>
  upcoming.some((one) => now > one.cancelUntil && now <= one.moveUntil)
    ? HANDOFF_OFFER_MOVE
    : undefined;

const HandoffKind = { late: 'late', cancel: 'cancel', absent: 'absent' } as const;
type HandoffKind = (typeof HandoffKind)[keyof typeof HandoffKind];

function handoffKind(reason: string): HandoffKind | undefined {
  if (MOVE_WORD.test(reason) && DEADLINE_WORD.test(reason)) return HandoffKind.late;
  if (CANCEL_WORD.test(reason)) return HandoffKind.cancel;
  return isAbsenceReason(reason) ? HandoffKind.absent : undefined;
}

type Refusal = (upcoming: readonly UpcomingView[], now: Date) => object | undefined;
/** H-301: with nothing booked here, a cancellation or an absence never stops the assistant. */
const REFUSALS: Readonly<Record<HandoffKind, Refusal>> = {
  [HandoffKind.late]: (upcoming, now) =>
    upcoming.length > 0 && upcoming.every((one) => now <= one.moveUntil && !one.sameDayOnly)
      ? HANDOFF_BEFORE_MOVE
      : undefined,
  [HandoffKind.cancel]: (upcoming, now) => {
    if (upcoming.length === 0) return HANDOFF_ABSENCE;
    return upcoming.every((one) => now <= one.cancelUntil)
      ? HANDOFF_AFTER_CANCEL_ASK
      : offerMove(upcoming, now);
  },
  [HandoffKind.absent]: (upcoming, now) =>
    upcoming.length === 0 ? HANDOFF_ABSENCE : offerMove(upcoming, now),
};
