import { adoptCalendarEvent } from '@app/db';
import type { Mention } from './calendar-match.ts';
import type { ToolContext } from './tools.ts';

// H-230 (owner, 22/12/2026): a client with no booking in the system but with a future event in
// the professional's Google Calendar named after her ("Jenifer" at 13h) asked for another time;
// the assistant booked a new one and the old event stayed. Now the list adopts such events as
// her appointments (as the panel does, H-224), so a change moves that appointment and its event,
// a cancellation follows the policy, and a reminder goes out. The match is the code's (title
// never leaves calendar-match.ts); adoption is idempotent, so a stale turn does no harm.

const MS_PER_MINUTE = 60_000;

interface ServiceRow {
  id: string;
  durationMinutes: number;
}

/** Adopts the client's future events as her appointments; true when any was adopted. */
export async function adoptMentions(
  context: Pick<ToolContext, 'db' | 'tenantId' | 'contactId' | 'now'>,
  mentions: readonly Mention[],
): Promise<boolean> {
  const { db, tenantId, contactId, now } = context;
  const future = mentions.filter((mention) => mention.start > now);
  if (future.length === 0) return false;
  const services = await db.withTenant(tenantId, (tx) =>
    tx.service.findMany({ where: { active: true }, select: { id: true, durationMinutes: true } }),
  );
  let adopted = false;
  // One adoption at a time: each takes its own lock and transaction.
  for (const mention of future) {
    const serviceId = serviceFor(services, mention);
    if (!serviceId) continue;
    const result = await adoptCalendarEvent(db, {
      tenantId,
      contactId,
      serviceId,
      professionalId: mention.professionalId,
      eventId: mention.eventId,
      startsAt: mention.start,
      endsAt: mention.end,
      attendeeName: mention.attendee,
      now,
    });
    adopted ||= result.ok;
  }
  return adopted;
}

/** The one service of the event's length, or the clinic's only service; none when unsure. */
export function serviceFor(services: readonly ServiceRow[], mention: Mention): string | undefined {
  const minutes = (mention.end.getTime() - mention.start.getTime()) / MS_PER_MINUTE;
  const sameLength = services.filter((service) => service.durationMinutes === minutes);
  if (sameLength.length === 1) return sameLength[0]?.id;
  return services.length === 1 ? services[0]?.id : undefined;
}
