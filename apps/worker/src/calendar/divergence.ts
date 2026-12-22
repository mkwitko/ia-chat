import { eventIdFor, overlaps, type ListedEvent } from '@app/core';
import { AppointmentStatus, CalendarSyncState } from '@app/db';

// H-176: how our agenda and one Google calendar can disagree. Pure: the same rows and events always
// give the same divergences. Nothing here changes a booking.

export const Divergence = {
  /** Our live appointment has no event in Google (never listed, or deleted there). */
  eventMissing: 'event_missing',
  /** The event exists but its time is not the appointment's. */
  timeMoved: 'time_moved',
  /** We cancelled the appointment; its event is still in Google. */
  cancelledStillInGoogle: 'cancelled_still_in_google',
  /** An event that is not ours makes the appointment's time busy: two things at once. */
  doubleBooked: 'double_booked',
} as const;
export type Divergence = (typeof Divergence)[keyof typeof Divergence];

export interface AuditAppointment {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  calendarSync: CalendarSyncState;
  /** H-224: an adopted Google event keeps its own id; ours is derived from the appointment. */
  googleEventId: string | null;
}

export interface Found {
  code: Divergence;
  appointmentId: string;
}

const LIVE: AppointmentStatus[] = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];
const same = (a: Date, b: Date): boolean => a.getTime() === b.getTime();

/** The Google event that belongs to the appointment: the stored id, else the derived one. */
export const eventIdOf = (appointment: Pick<AuditAppointment, 'id' | 'googleEventId'>): string =>
  appointment.googleEventId ?? eventIdFor(appointment.id);

function ownDivergences(
  appointment: AuditAppointment,
  event: ListedEvent | undefined,
): Divergence[] {
  const present = event && !event.cancelled ? event : undefined;
  if (appointment.status === AppointmentStatus.cancelled) {
    // A failed removal is already being retried every 15 minutes (H-124): not reported twice.
    const waiting = appointment.calendarSync === CalendarSyncState.failed;
    return present && !waiting ? [Divergence.cancelledStillInGoogle] : [];
  }
  if (!LIVE.includes(appointment.status) || appointment.calendarSync !== CalendarSyncState.synced)
    return [];
  if (!present) return [Divergence.eventMissing];
  const moved =
    !same(present.startsAt, appointment.startsAt) || !same(present.endsAt, appointment.endsAt);
  return moved ? [Divergence.timeMoved] : [];
}

/** `appointments` and `events` belong to one professional's calendar. */
export function findDivergences(input: {
  appointments: readonly AuditAppointment[];
  events: readonly ListedEvent[];
}): Found[] {
  const { appointments, events } = input;
  const byId = new Map(events.map((event) => [event.id, event]));
  const ours = new Set(appointments.map(eventIdOf));
  const others = events.filter(
    (event) => !ours.has(event.id) && !event.cancelled && !event.transparent,
  );
  return appointments.flatMap((appointment) => {
    const codes = ownDivergences(appointment, byId.get(eventIdOf(appointment)));
    const busy =
      LIVE.includes(appointment.status) &&
      others.some((other) =>
        overlaps(
          { start: other.startsAt, end: other.endsAt },
          { start: appointment.startsAt, end: appointment.endsAt },
        ),
      );
    return [...codes, ...(busy ? [Divergence.doubleBooked] : [])].map((code) => ({
      code,
      appointmentId: appointment.id,
    }));
  });
}
