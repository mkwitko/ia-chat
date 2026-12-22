import {
  AppointmentStatus,
  MessageAuthor,
  moveFromChat,
  type CalendarResolver,
  type ChatRescheduleOutcome,
  type Db,
  type Tx,
} from '@app/db';
import { decidedStart, type ChatDecider, type DecideInput, type Decision } from './decide.ts';

// H-227 (owner, 22/12/2026): the professional rescheduled in the chat ("vem 9 então"); after a
// quiet wait the appointment follows by itself and the panel offers "Desfazer". Never a message
// to the patient from here: the professional already told them (the booking's own confirmation
// template is planned again, as for any move).

const RECENT_MESSAGES = 20;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export const NOTHING = 'nothing';
export type JobOutcome = ChatRescheduleOutcome | typeof NOTHING;

export interface RescheduleJobDeps {
  db: Db;
  decide: ChatDecider;
  calendar?: CalendarResolver | undefined;
  now?: () => Date;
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
  const loaded = await deps.db.withTenant(tenantId, (tx) => load(tx, { target, now }));
  if (!loaded) return NOTHING;
  const decision = await deps.decide(loaded);
  const move = acceptable(decision, loaded);
  if (!move) return NOTHING;
  const calendar = (await deps.calendar?.(tenantId)) ?? undefined;
  const outcome = await moveFromChat(deps.db, {
    tenantId,
    conversationId,
    contactId: loaded.contactId,
    ...move,
    now,
    calendar,
  });
  return outcome ?? NOTHING;
}

/** The code's checks on the model's answer: a listed appointment, a new future time, not tried. */
export function acceptable(
  decision: Decision,
  loaded: Loaded,
): { appointmentId: string; startsAt: Date } | null {
  if (!decision.agreed) return null;
  const appointment = loaded.appointments.find((one) => one.id === decision.appointmentId);
  const startsAt = decidedStart(decision, loaded.timezone);
  if (!appointment || !startsAt) return null;
  const time = startsAt.getTime();
  if (time <= loaded.now.getTime() || time === appointment.startsAt.getTime()) return null;
  if (loaded.tried.has(time)) return null;
  return { appointmentId: appointment.id, startsAt };
}

async function load(
  tx: Tx,
  { target, now }: { target: RescheduleTarget; now: Date },
): Promise<Loaded | null> {
  const { tenantId, conversationId, at } = target;
  // Debounce: a newer message of the professional armed its own job.
  const newer = await tx.message.count({
    where: { conversationId, author: MessageAuthor.human, createdAt: { gt: at } },
  });
  const conversation = await tx.conversation.findUnique({
    where: { id: conversationId },
    select: { contactId: true, tenant: { select: { timezone: true } } },
  });
  if (newer > 0 || !conversation) return null;
  const appointments = await tx.appointment.findMany({
    where: { contactId: conversation.contactId, status: { in: LIVE }, startsAt: { gt: now } },
    include: { service: { select: { name: true } } },
    orderBy: { startsAt: 'asc' },
  });
  if (appointments.length === 0) return null;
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
    lines: await recentLines(tx, conversationId),
    tried: await triedTimes(tx, conversationId),
  };
}

async function recentLines(tx: Tx, conversationId: string) {
  const rows = await tx.message.findMany({
    where: { conversationId, text: { not: null }, redactedAt: null },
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
