import { AppointmentStatus, type Tx } from '@app/db';

interface ReturningInput {
  appointment: {
    id: string;
    contactId: string;
    startsAt: Date;
    attendeeName: string | null;
  };
  /** The professional marked the person as an existing client in the client's file. */
  marked: boolean;
  now: Date;
}

const VISITED = [
  AppointmentStatus.scheduled,
  AppointmentStatus.confirmed,
  AppointmentStatus.completed,
];

/**
 * H-281: already a client = marked by the professional, or with an earlier visit neither cancelled
 * nor missed. Someone booked by another person (H-155) counts by their own visits: a newcomer
 * still needs to know how to arrive.
 */
export async function isReturning(tx: Tx, { appointment, marked, now }: ReturningInput) {
  const { contactId, attendeeName, startsAt: next } = appointment;
  if (marked && attendeeName === null) return true;
  const earlier = await tx.appointment.findFirst({
    where: {
      contactId,
      attendeeName,
      id: { not: appointment.id },
      endsAt: { lte: next < now ? next : now },
      status: { in: VISITED },
    },
    select: { id: true },
  });
  return earlier !== null;
}
