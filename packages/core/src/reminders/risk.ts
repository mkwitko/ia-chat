import { MS_PER_DAY } from '../agenda/zoned.ts';

// H-105 (spec 03, "Lembrete reforçado") and H-132 (JOR-06): plain rules, no model, no score. They
// pick the bookings that get one extra reminder and the ones worth a phone call on Início; they
// never cancel, block or charge.

/** The extra reminder goes out this long before the appointment (48 h). */
export const RISK_REMINDER_MINUTES = 2_880;
/** A booking made more than this many days ahead is at risk (people forget). */
export const RISK_LEAD_DAYS = 7;
/** This many reschedules of the same booking is a risk signal. */
export const RISK_RESCHEDULES = 2;

export const RiskReason = {
  firstVisit: 'first_visit',
  earlierNoShow: 'earlier_no_show',
  bookedFarAhead: 'booked_far_ahead',
  rescheduledOften: 'rescheduled_often',
  reminderUnanswered: 'reminder_unanswered',
} as const;
export type RiskReason = (typeof RiskReason)[keyof typeof RiskReason];

export interface RiskFacts {
  startsAt: Date;
  /** When the booking was made (at booking time, the current instant). */
  now: Date;
  /** No other appointment of this client was ever booked (cancelled ones do not count). */
  firstEver: boolean;
  /** The client has a recorded no-show. */
  hadNoShow: boolean;
  /** How many times this booking was moved (the chain of `rescheduled_from`). */
  reschedules?: number | undefined;
  /** A reminder went out and the client wrote nothing since. */
  reminderUnanswered?: boolean | undefined;
}

/** Every reason that applies, in a fixed order; empty means no risk. */
export function noShowRiskReasons(facts: RiskFacts): RiskReason[] {
  const leadMs = facts.startsAt.getTime() - facts.now.getTime();
  const signals: [boolean, RiskReason][] = [
    [facts.firstEver, RiskReason.firstVisit],
    [facts.hadNoShow, RiskReason.earlierNoShow],
    [leadMs > RISK_LEAD_DAYS * MS_PER_DAY, RiskReason.bookedFarAhead],
    [(facts.reschedules ?? 0) >= RISK_RESCHEDULES, RiskReason.rescheduledOften],
    [facts.reminderUnanswered === true, RiskReason.reminderUnanswered],
  ];
  return signals.filter(([on]) => on).map(([, reason]) => reason);
}

export const isNoShowRisk = (facts: RiskFacts): boolean => noShowRiskReasons(facts).length > 0;
