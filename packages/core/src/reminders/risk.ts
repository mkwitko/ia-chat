import { MS_PER_DAY } from '../agenda/zoned.ts';

// H-105 (spec 03, "Lembrete reforçado"): plain rules, no model, decide which bookings get one
// extra reminder asking for an explicit reply.

/** The extra reminder goes out this long before the appointment (48 h). */
export const RISK_REMINDER_MINUTES = 2_880;
/** A booking made more than this many days ahead is at risk (people forget). */
export const RISK_LEAD_DAYS = 7;

export interface RiskFacts {
  startsAt: Date;
  now: Date;
  /** No other appointment of this client was ever booked (cancelled ones do not count). */
  firstEver: boolean;
  /** The client has a recorded no-show. */
  hadNoShow: boolean;
}

export function isNoShowRisk({ startsAt, now, firstEver, hadNoShow }: RiskFacts): boolean {
  const leadMs = startsAt.getTime() - now.getTime();
  return firstEver || hadNoShow || leadMs > RISK_LEAD_DAYS * MS_PER_DAY;
}
