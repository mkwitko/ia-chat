import { AppointmentCreator, ChatRescheduleOutcome } from '../../generated/prisma/enums.ts';
import type { Db, Tx } from '../index.ts';
import type { Calendars } from '../calendar/link.ts';
import { cancelAppointment } from './appointments.ts';
import { relocateAppointment } from './chat-reschedule.ts';
import { LIVE } from './guards.ts';

// H-227: what the panel shows of the chat moves, and "Desfazer" (back to the old time). H-265: a
// visit the chat booked is cancelled instead.

const LIST_LIMIT = 20;

export const UndoResult = {
  undone: 'undone',
  notFound: 'not_found',
  /** The old time was taken in the meantime. */
  conflict: 'conflict',
} as const;
export type UndoResult = (typeof UndoResult)[keyof typeof UndoResult];

export interface UndoRequest {
  tenantId: string;
  id: string;
  now: Date;
  calendar?: Calendars | undefined;
}

export async function undoChatReschedule(db: Db, req: UndoRequest): Promise<UndoResult> {
  const row = await db.withTenant(req.tenantId, (tx) =>
    tx.chatReschedule.findFirst({ where: { id: req.id, outcome: ChatRescheduleOutcome.moved } }),
  );
  if (!row?.toAppointmentId) return UndoResult.notFound;
  const { tenantId, now, calendar } = req;
  const booked = { tenantId, contactId: row.contactId, appointmentId: row.toAppointmentId };
  if (!row.fromStartsAt) return undoBooking(db, req, booked);
  const move = { ...booked, startsAt: row.fromStartsAt, now, calendar };
  const result = await relocateAppointment(db, move, async (tx) => {
    await tx.chatReschedule.update({
      where: { id: row.id },
      data: { outcome: ChatRescheduleOutcome.undone },
    });
  });
  if (result.ok) return UndoResult.undone;
  return result.conflict ? UndoResult.conflict : UndoResult.notFound;
}

interface Booked {
  tenantId: string;
  contactId: string;
  appointmentId: string;
}

async function undoBooking(db: Db, req: UndoRequest, booked: Booked): Promise<UndoResult> {
  const { now, calendar } = req;
  const createdBy = AppointmentCreator.human;
  const result = await cancelAppointment(db, { ...booked, createdBy, now, calendar });
  if (!result.ok) return UndoResult.notFound;
  await db.withTenant(req.tenantId, (tx) =>
    tx.chatReschedule.update({
      where: { id: req.id },
      data: { outcome: ChatRescheduleOutcome.undone },
    }),
  );
  return UndoResult.undone;
}

export interface ChatRescheduleView {
  id: string;
  outcome: ChatRescheduleOutcome;
  /** Null: a new visit (H-265). */
  fromStartsAt: Date | null;
  toStartsAt: Date;
  at: Date;
  /** Moved, and both times still ahead with the new appointment live. */
  undoable: boolean;
}

/** The conversation's recent chat moves, oldest first (they sit in the timeline). */
export async function listChatReschedules(
  tx: Tx,
  { conversationId, now }: { conversationId: string; now: Date },
): Promise<ChatRescheduleView[]> {
  const rows = await tx.chatReschedule.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'desc' },
    take: LIST_LIMIT,
  });
  const live = await tx.appointment.findMany({
    where: {
      id: { in: rows.flatMap((row) => row.toAppointmentId ?? []) },
      status: { in: LIVE },
      startsAt: { gt: now },
    },
    select: { id: true },
  });
  const liveIds = new Set(live.map((one) => one.id));
  return rows.toReversed().map((row) => ({
    id: row.id,
    outcome: row.outcome,
    fromStartsAt: row.fromStartsAt,
    toStartsAt: row.toStartsAt,
    at: row.createdAt,
    undoable:
      row.outcome === ChatRescheduleOutcome.moved &&
      (row.fromStartsAt === null || row.fromStartsAt > now) &&
      liveIds.has(row.toAppointmentId ?? ''),
  }));
}
