import { whenLabel } from '@app/agent';
import { namesClient, words, type TitledInterval } from '@app/core';
import { isKnownClient, MessageAuthor, readOnly, type CalendarLink, type Tx } from '@app/db';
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
  /** H-301: the title names who this contact brings (a child, a partner), not the contact. */
  attendee?: string | undefined;
}

/** What the lookup needs of the turn; the chat check has no turn (H-265). */
export type MentionContext = Pick<
  ToolContext,
  'db' | 'tenantId' | 'contactId' | 'conversationId' | 'now' | 'calendar'
>;

interface Named {
  name: string;
  firstNameShared: boolean;
  attendee?: string;
}

/**
 * The professional's events that name this client, or somebody they already brought to a visit
 * (H-301), in time order; none on any failure. `attendee`: one more name, agreed in the chat.
 */
export async function calendarMentions(
  context: MentionContext,
  attendee?: string,
): Promise<Mention[]> {
  const { tenantId, contactId, now } = context;
  const calendars = await context.calendar?.(tenantId);
  if (!calendars) return [];
  const client = await readOnly(context.db).withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.findUnique({ where: { id: contactId } });
    if (!contact?.name || !(await knownToProfessional(tx, context))) return null;
    const own = await named(tx, contactId, contact.name);
    const brought = await broughtBy(tx, contactId);
    const others = [...new Set(attendee ? [...brought, attendee] : brought)];
    const names = [own];
    for (const name of others)
      names.push({ ...(await named(tx, contactId, name)), attendee: name });
    const professionals = await tx.professional.findMany({ select: { id: true } });
    return { names, professionals };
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
      (await titlesOf(link, range)).flatMap(({ id: eventId, title, start, end }): Mention[] => {
        const match = client.names.find((one) => namesClient(title, one));
        return match ? [{ eventId, professionalId: id, start, end, attendee: match.attendee }] : [];
      }),
    ),
  );
  return found.flat().sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** A first name another contact also has only matches with the last name beside it. */
async function named(tx: Tx, contactId: string, name: string): Promise<Named> {
  const first = words(name)[0];
  const namesakes = first
    ? await tx.contact.count({
        where: { id: { not: contactId }, name: { startsWith: first, mode: 'insensitive' } },
      })
    : 0;
  return { name, firstNameShared: namesakes > 0 };
}

async function broughtBy(tx: Tx, contactId: string): Promise<string[]> {
  const rows = await tx.appointment.findMany({
    where: { contactId, attendeeName: { not: null } },
    distinct: ['attendeeName'],
    select: { attendeeName: true },
  });
  return rows.flatMap((row) => (row.attendeeName ? [row.attendeeName] : []));
}

/**
 * H-239: a name is what the person typed or their WhatsApp profile, so it proves nothing. The
 * event of "Maria" is only this contact's when the professional has dealt with them: an earlier
 * appointment, the client mark (H-283), or a message of the professional's own in this conversation.
 */
async function knownToProfessional(
  tx: Tx,
  { contactId, conversationId }: Pick<ToolContext, 'contactId' | 'conversationId'>,
): Promise<boolean> {
  if (await isKnownClient(tx, contactId)) return true;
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
