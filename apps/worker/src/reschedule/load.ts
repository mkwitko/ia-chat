import { AppointmentStatus, ConversationControl, MessageAuthor, type Tx } from '@app/db';
import type { DecideInput } from './decide.ts';

// H-227, H-265: what the chat check reads before it asks the model.

const RECENT_MESSAGES = 20;
/** H-258: an older agreement is about another visit. */
const RECENT_MS = 172_800_000;
export const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

/** With nothing booked, a conversation that names no hour is never sent to the model. */
const SAYS_TIME =
  /\d|meio[ -]?dia|(?<!\p{L})(?:uma|duas|tr.s|quatro|cinco|seis|sete|oito|nove|dez|onze)(?!\p{L})/iu;

export interface RescheduleTarget {
  tenantId: string;
  conversationId: string;
  /** When the professional's message that armed this job was stored. */
  at: Date;
}

export interface Loaded extends DecideInput {
  contactId: string;
  contactName: string | null;
  /** Times this conversation already moved to (or failed to): never tried twice, even undone. */
  tried: ReadonlySet<number>;
}

/** The conversation this job still answers for; none when a newer message armed another one. */
async function currentConversation(tx: Tx, { conversationId, at }: RescheduleTarget) {
  const conversation = await tx.conversation.findUnique({
    where: { id: conversationId },
    select: {
      contactId: true,
      control: true,
      contact: { select: { personal: true, name: true } },
      tenant: { select: { timezone: true } },
    },
  });
  // H-221: a contact marked personal is never read.
  if (!conversation || conversation.contact.personal) return null;
  // Debounce: a newer message armed its own job (the patient's only with the professional, arm.ts).
  const arming =
    conversation.control === ConversationControl.human
      ? [MessageAuthor.human, MessageAuthor.patient]
      : [MessageAuthor.human];
  const newer = await tx.message.count({
    where: { conversationId, author: { in: arming }, createdAt: { gt: at } },
  });
  return newer > 0 ? null : conversation;
}

export async function load(
  tx: Tx,
  { target, now }: { target: RescheduleTarget; now: Date },
): Promise<Loaded | null> {
  const { tenantId, conversationId } = target;
  const conversation = await currentConversation(tx, target);
  if (!conversation) return null;
  const appointments = await tx.appointment.findMany({
    where: { contactId: conversation.contactId, status: { in: LIVE }, startsAt: { gt: now } },
    include: { service: { select: { name: true } } },
    orderBy: { startsAt: 'asc' },
  });
  const booked = await agendaSettledAt(tx, conversation.contactId, appointments);
  const since = new Date(Math.max(booked, now.getTime() - RECENT_MS));
  const lines = await recentLines(tx, { conversationId, since });
  if (appointments.length === 0 && !lines.some((line) => SAYS_TIME.test(line.text))) return null;
  return {
    tenantId,
    contactId: conversation.contactId,
    contactName: conversation.contact.name,
    timezone: conversation.tenant.timezone,
    now,
    appointments: appointments.map((one) => ({
      id: one.id,
      startsAt: one.startsAt,
      serviceName: one.service.name,
    })),
    lines,
    tried: await triedTimes(tx, conversationId),
  };
}

/**
 * Said before the visit was booked, it was not about moving it. H-265: with none ahead, said
 * before the last one was cancelled or attended, it was about that one.
 */
async function agendaSettledAt(
  tx: Tx,
  contactId: string,
  live: readonly { createdAt: Date }[],
): Promise<number> {
  if (live.length > 0) return Math.min(...live.map((one) => one.createdAt.getTime()));
  const last = await tx.appointment.findFirst({
    where: { contactId },
    orderBy: { updatedAt: 'desc' },
    select: { updatedAt: true },
  });
  return last?.updatedAt.getTime() ?? 0;
}

async function recentLines(
  tx: Tx,
  { conversationId, since }: { conversationId: string; since: Date },
) {
  const rows = await tx.message.findMany({
    where: {
      conversationId,
      text: { not: null },
      redactedAt: null,
      deletedAt: null,
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
    take: RECENT_MESSAGES,
    select: { author: true, text: true, createdAt: true, providerTimestamp: true },
  });
  return rows.toReversed().map((row) => ({
    author: row.author,
    text: row.text ?? '',
    at: row.providerTimestamp ?? row.createdAt,
  }));
}

async function triedTimes(tx: Tx, conversationId: string): Promise<Set<number>> {
  const rows = await tx.chatReschedule.findMany({
    where: { conversationId },
    select: { toStartsAt: true },
  });
  return new Set(rows.map((row) => row.toStartsAt.getTime()));
}
