import { whenLabel } from '@app/agent';
import { namesClient, words, type TitledInterval } from '@app/core';
import { readOnly, type CalendarLink } from '@app/db';
import type { ToolContext } from './tools.ts';

// H-222 (owner, 22/12/2026): "está marcado?" with no booking in the system also looks at the
// professional's Google Calendar. The event title is read here, by code, and never leaves this
// file: the model gets only the day and time of an event whose title names this client.

const LOOKAHEAD_MS = 5_184_000_000; // 60 days
const LOOKBACK_MS = 7_200_000; // 2 hours: "cheguei" for a visit that just started
const DEADLINE_MS = 3_000;

/** Day and time of the professional's events that name this client; none on any failure. */
export async function calendarMentions(context: ToolContext): Promise<string[]> {
  const { tenantId, contactId, now, timezone } = context;
  const calendars = await context.calendar?.(tenantId);
  if (!calendars) return [];
  const db = readOnly(context.db);
  const client = await db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.findUnique({ where: { id: contactId } });
    const first = contact?.name ? words(contact.name)[0] : undefined;
    if (!contact?.name || !first) return null;
    const namesakes = await tx.contact.count({
      where: { id: { not: contactId }, name: { startsWith: first, mode: 'insensitive' } },
    });
    const professionals = await tx.professional.findMany({ select: { id: true } });
    return { name: contact.name, firstNameShared: namesakes > 0, professionals };
  });
  if (!client) return [];
  const range = {
    from: new Date(now.getTime() - LOOKBACK_MS),
    to: new Date(now.getTime() + LOOKAHEAD_MS),
  };
  const links = client.professionals.flatMap(({ id }) => calendars(id) ?? []);
  const events = (await Promise.all(links.map((link) => titlesOf(link, range)))).flat();
  return events
    .filter((event) => namesClient(event.title, client))
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .map((event) => whenLabel(event.start, timezone));
}

function titlesOf(link: CalendarLink, range: { from: Date; to: Date }): Promise<TitledInterval[]> {
  const call = link.provider.eventTitles?.({ calendarId: link.calendarId, ...range });
  const late = new Promise<TitledInterval[]>((resolve) => {
    setTimeout(resolve, DEADLINE_MS, []).unref();
  });
  return Promise.race([call?.catch(() => []) ?? Promise.resolve([]), late]);
}
