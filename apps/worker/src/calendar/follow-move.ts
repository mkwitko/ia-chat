import { followCalendarTime, type Db } from '@app/db';
import { Divergence } from './divergence.ts';
import type { ListedEvent } from '@app/core';

// H-225: the professional moved our event in Google ("vem 9 então", and dragged it): the
// appointment takes the event's time, so reminders and the agenda say what was agreed.

export const FOLLOWED = 'followed_google';

interface Moved {
  code: Divergence;
  row: { id: string };
  event: ListedEvent | undefined;
}

/** True when the appointment now has the event's time. */
export async function followMove(
  db: Db,
  found: Moved,
  scope: { tenantId: string; now: Date },
): Promise<boolean> {
  const { code, row, event } = found;
  if (code !== Divergence.timeMoved || !event || event.cancelled) return false;
  if (event.startsAt.getTime() <= scope.now.getTime()) return false;
  return followCalendarTime(db, {
    ...scope,
    appointmentId: row.id,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
  });
}
