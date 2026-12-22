import { ChatRescheduleOutcome } from '../../generated/prisma/enums.ts';
import type { Db, Tx } from '../index.ts';
import type { Calendars } from '../calendar/link.ts';
import { relocateAppointment } from './chat-reschedule.ts';
import { LIVE } from './guards.ts';

// H-227: what the panel shows of the chat moves, and "Desfazer" (back to the old time).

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
  const move = {
    tenantId: req.tenantId,
    contactId: row.contactId,
    appointmentId: row.toAppointmentId,
    startsAt: row.fromStartsAt,
    now: req.now,
    calendar: req.calendar,
  };
  const result = await relocateAppointment(db, move, async (tx) => {
    await tx.chatReschedule.update({
      where: { id: row.id },
      data: { outcome: ChatRescheduleOutcome.undone },
    });
  });
  if (result.ok) return UndoResult.undone;
  return result.conflict ? UndoResult.conflict : UndoResult.notFound;
}

export interface ChatRescheduleView {
  id: string;
  outcome: ChatRescheduleOutcome;
  fromStartsAt: Date;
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
      row.fromStartsAt > now &&
      liveIds.has(row.toAppointmentId ?? ''),
  }));
}
