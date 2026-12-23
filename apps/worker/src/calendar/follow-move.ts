import { cancelPendingMessages, followCalendarTime, type Db } from '@app/db';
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

/**
 * True when the appointment now has the event's time. When it cannot follow (the new time collides
 * with another appointment, or already passed), its waiting reminders carry a time that is no
 * longer true, so they never go out (H-236).
 * ponytail: an event dragged back to the old time gets no reminders again; reschedule if it matters.
 */
export async function followMove(
  db: Db,
  found: Moved,
  scope: { tenantId: string; now: Date },
): Promise<boolean> {
  const { code, row, event } = found;
  if (code !== Divergence.timeMoved || !event || event.cancelled) return false;
  const ahead = event.startsAt.getTime() > scope.now.getTime();
  const { startsAt, endsAt } = event;
  const followed =
    ahead && (await followCalendarTime(db, { ...scope, appointmentId: row.id, startsAt, endsAt }));
  if (!followed) await db.withTenant(scope.tenantId, (tx) => cancelPendingMessages(tx, row.id));
  return followed;
}
