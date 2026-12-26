import { localParts, weekdayOf } from '@app/core';
import { closedOn, type Tx } from '@app/db';
import { nextDayOnly } from './hours.ts';

/** H-70 and H-99: closed-now promise and today's opening hours. H-255: none on a closed day. */
export async function hoursNow(tx: Tx, tenant: Parameters<typeof nextDayOnly>[0], now: Date) {
  const { timezone, availability } = tenant;
  const today = localParts(now, timezone);
  const closed = availability.length > 0 && (await closedOn(tx, { date: today, timezone }));
  const hours = closed
    ? availability.filter((rule) => rule.weekday !== weekdayOf(today))
    : availability;
  return { nextDayOnly: nextDayOnly({ ...tenant, availability: hours }, now), hours };
}
