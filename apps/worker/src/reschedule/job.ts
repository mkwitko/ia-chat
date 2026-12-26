import {
  AppointmentStatus,
  ChatRescheduleOutcome,
  ConversationControl,
  MessageAuthor,
  bookFromChat,
  moveFromChat,
  type CalendarResolver,
  type Db,
  type Tx,
} from '@app/db';
import { adoptMentions } from '../agent/calendar-adopt.ts';
import { calendarMentions, type Mention } from '../agent/calendar-match.ts';
import { NotifyReason } from '../notify/reasons.ts';
import { decidedStart, type ChatDecider, type DecideInput, type Decision } from './decide.ts';

// H-227 (owner, 22/12/2026): the professional rescheduled in the chat ("vem 9 então"); after a
// quiet wait the appointment follows by itself and the panel offers "Desfazer". Never a message
// to the patient from here: the professional already told them (the booking's own confirmation
// template is planned again, as for any move).

const READABLE = { text: { not: null }, redactedAt: null, deletedAt: null };
const RECENT_MESSAGES = 20;
/** H-258: an older agreement is about another visit. */
const RECENT_MS = 172_800_000;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

const CALENDAR_VISIT = 'Atendimento';
/** With nothing booked, a conversation that names no hour is never sent to the model. */
const SAYS_TIME =
  /\d|meio[ -]?dia|(?<!\p{L})(?:uma|duas|tr.s|quatro|cinco|seis|sete|oito|nove|dez|onze)(?!\p{L})/iu;

export const NOTHING = 'nothing';
export type JobOutcome = ChatRescheduleOutcome | typeof NOTHING;

export interface RescheduleJobDeps {
  db: Db;
  decide: ChatDecider;
  calendar?: CalendarResolver | undefined;
  now?: () => Date;
  /** H-258, H-265: the agreed time was taken, or a new visit was booked: the professional hears. */
  tell?: ((target: RescheduleTarget, reason: NotifyReason) => void) | undefined;
}

export interface RescheduleTarget {
  tenantId: string;
  conversationId: string;
  /** When the professional's message that armed this job was stored. */
  at: Date;
}

interface Loaded extends DecideInput {
  contactId: string;
  /** Times this conversation already moved to (or failed to): never tried twice, even undone. */
  tried: ReadonlySet<number>;
}

export async function runChatReschedule(
  deps: RescheduleJobDeps,
  target: RescheduleTarget,
): Promise<JobOutcome> {
  const now = deps.now?.() ?? new Date();
  const { tenantId, conversationId } = target;
  const stored = await deps.db.withTenant(tenantId, (tx) => load(tx, { target, now }));
  if (!stored) return NOTHING;
  // H-265: nothing booked here, but the professional may have the visit in Google by the name.
  const lookup = { ...deps, tenantId, conversationId, contactId: stored.contactId, now };
  const inGoogle = stored.appointments.length > 0 ? [] : await calendarMentions(lookup);
  const mentions = inGoogle.filter((mention) => mention.start > now);
  const loaded = mentions.length > 0 ? { ...stored, appointments: mentions.map(listed) } : stored;
  const change = acceptable(await deps.decide(loaded), loaded);
  if (!change) return NOTHING;
  const calendar = (await deps.calendar?.(tenantId)) ?? undefined;
  const { startsAt } = change;
  const request = {
    tenantId,
    conversationId,
    contactId: loaded.contactId,
    startsAt,
    now,
    calendar,
  };
  if (change.appointmentId === null) {
    const outcome = await bookFromChat(deps.db, request);
    if (outcome) deps.tell?.(target, BOOK_NOTICE[outcome]);
    return outcome ?? NOTHING;
  }
  const mention = mentions.find((one) => one.eventId === change.appointmentId);
  const appointmentId = mention ? await adopted(lookup, mention) : change.appointmentId;
  if (!appointmentId) return NOTHING;
  const outcome = await moveFromChat(deps.db, { ...request, appointmentId });
  if (outcome === ChatRescheduleOutcome.failed) deps.tell?.(target, NotifyReason.chatMoveFailed);
  return outcome ?? NOTHING;
}

const BOOK_NOTICE = {
  [ChatRescheduleOutcome.moved]: NotifyReason.chatBooked,
  [ChatRescheduleOutcome.undone]: NotifyReason.chatBooked,
  [ChatRescheduleOutcome.failed]: NotifyReason.chatBookFailed,
} satisfies Record<ChatRescheduleOutcome, NotifyReason>;

const listed = (mention: Mention) => ({
  id: mention.eventId,
  startsAt: mention.start,
  serviceName: CALENDAR_VISIT,
});

/** The event becomes the person's appointment (H-230), so the move takes the event along. */
async function adopted(
  lookup: Parameters<typeof adoptMentions>[0],
  mention: Mention,
): Promise<string | undefined> {
  await adoptMentions(lookup, [mention]);
  const found = await lookup.db.withTenant(lookup.tenantId, (tx) =>
    tx.appointment.findFirst({
      where: { googleEventId: mention.eventId, status: { in: LIVE } },
      select: { id: true },
    }),
  );
  return found?.id;
}

/** What the code accepts of the model's answer; `appointmentId` null books a new visit. */
export interface Change {
  appointmentId: string | null;
  startsAt: Date;
}

/** The code's checks on the model's answer: a listed appointment, a new future time, not tried. */
export function acceptable(decision: Decision, loaded: Loaded): Change | null {
  if (!decision.agreed) return null;
  const startsAt = decidedStart(decision, loaded.timezone);
  if (!startsAt) return null;
  const time = startsAt.getTime();
  if (time <= loaded.now.getTime() || loaded.tried.has(time)) return null;
  if (loaded.appointments.length === 0) return { appointmentId: null, startsAt };
  const appointment = loaded.appointments.find((one) => one.id === decision.appointmentId);
  if (!appointment || time === appointment.startsAt.getTime()) return null;
  return { appointmentId: appointment.id, startsAt };
}

/** The conversation this job still answers for; none when a newer message armed another one. */
async function currentConversation(tx: Tx, { conversationId, at }: RescheduleTarget) {
  const conversation = await tx.conversation.findUnique({
    where: { id: conversationId },
    select: {
      contactId: true,
      control: true,
      contact: { select: { personal: true } },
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

async function load(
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
    where: { conversationId, ...READABLE, createdAt: { gte: since } },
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
