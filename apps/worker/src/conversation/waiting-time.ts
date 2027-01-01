import { localParts } from '@app/core';
import { SendingHours } from '../waitlist/tenants.ts';

// H-308 (pilot, 31/12/2026): the patient asked which house it was at 11:18 and the assistant
// answered at 16:50. An answer that late is worse than none. The night does not count, so what came
// in at 22:00 is still fresh at 08:00.

const MAX_WAIT_MINUTES = 60;
const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60_000;

/** Minutes between the two instants, counting only from 08:00 to 21:00 on the clinic's clock. */
export function openMinutes(from: Date, to: Date, timezone: string): number {
  const start = localParts(from, timezone).minuteOfDay;
  const end = start + (to.getTime() - from.getTime()) / MS_PER_MINUTE;
  let open = 0;
  for (let day = 0; day < end; day += MINUTES_PER_DAY)
    open += Math.max(
      0,
      Math.min(end, day + SendingHours.until) - Math.max(start, day + SendingHours.from),
    );
  return open;
}

/** Never shorter than the tenant's own pause, or a 3-hour pause would never end in an answer. */
export const waitedTooLong = (
  last: Date,
  now: Date,
  { timezone, resumeAfterMinutes }: { timezone: string; resumeAfterMinutes: number | null },
): boolean =>
  openMinutes(last, now, timezone) > Math.max(MAX_WAIT_MINUTES, resumeAfterMinutes ?? 0);
