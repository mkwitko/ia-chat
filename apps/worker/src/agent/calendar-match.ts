import { whenLabel } from '@app/agent';
import { namesClient, words, type TitledInterval } from '@app/core';
import { MessageAuthor, readOnly, type CalendarLink, type Tx } from '@app/db';
import type { ToolContext } from './tools.ts';

// H-222 (owner, 22/12/2026): "está marcado?" with no booking in the system also looks at the
// professional's Google Calendar. The event title is read here, by code, and never leaves this
// file: the model gets only the day and time of an event whose title names this client.

const LOOKAHEAD_MS = 5_184_000_000; // 60 days
const LOOKBACK_MS = 7_200_000; // 2 hours: "cheguei" for a visit that just started
const DEADLINE_MS = 3_000;

/** One of the professional's events whose title names this client (the title stays here). */
export interface Mention {
  eventId: string;
  professionalId: string;
  start: Date;
  end: Date;
}

/** What the lookup needs of the turn; the chat check has no turn (H-265). */
export type MentionContext = Pick<
  ToolContext,
  'db' | 'tenantId' | 'contactId' | 'conversationId' | 'now' | 'calendar'
>;

/** The professional's events that name this client, in time order; none on any failure. */
export async function calendarMentions(context: MentionContext): Promise<Mention[]> {
  const { tenantId, contactId, now } = context;
  const calendars = await context.calendar?.(tenantId);
  if (!calendars) return [];
  const client = await readOnly(context.db).withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.findUnique({ where: { id: contactId } });
    const first = contact?.name ? words(contact.name)[0] : undefined;
    if (!contact?.name || !first) return null;
    if (!(await knownToProfessional(tx, context))) return null;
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
  const linked = client.professionals.flatMap(({ id }) => {
    const link = calendars(id);
    return link ? [{ id, link }] : [];
  });
  const found = await Promise.all(
    linked.map(async ({ id, link }) =>
      (await titlesOf(link, range))
        .filter((event) => namesClient(event.title, client))
        .map((event) => ({ eventId: event.id, professionalId: id, ...event })),
    ),
  );
  return found
    .flat()
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .map(({ eventId, professionalId, start, end }) => ({ eventId, professionalId, start, end }));
}

/**
 * H-239: a name is what the person typed or their WhatsApp profile, so it proves nothing. The
 * event of "Maria" is only this contact's when the professional has dealt with them: an earlier
 * appointment, or a message of the professional's own in this conversation.
 */
async function knownToProfessional(
  tx: Tx,
  { contactId, conversationId }: Pick<ToolContext, 'contactId' | 'conversationId'>,
): Promise<boolean> {
  const booked = await tx.appointment.count({ where: { contactId } });
  if (booked > 0) return true;
  const written = await tx.message.count({
    where: { conversationId, author: MessageAuthor.human },
  });
  return written > 0;
}

/** Day and time labels of the mentions, for the model. */
export const mentionLabels = (mentions: readonly Mention[], timezone: string): string[] =>
  mentions.map((mention) => whenLabel(mention.start, timezone));

function titlesOf(link: CalendarLink, range: { from: Date; to: Date }): Promise<TitledInterval[]> {
  const call = link.provider.eventTitles?.({ calendarId: link.calendarId, ...range });
  const late = new Promise<TitledInterval[]>((resolve) => {
    setTimeout(resolve, DEADLINE_MS, []).unref();
  });
  return Promise.race([call?.catch(() => []) ?? Promise.resolve([]), late]);
}
