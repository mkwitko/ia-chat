import { attendedLabel, eventIdFor, withPeople, type CalendarEvent } from '@app/core';
import { CalendarSyncState } from '../../generated/prisma/enums.ts';
import { toView } from '../agenda/view.ts';
import { AgendaError, type AgendaResult, type AppointmentView } from '../agenda/types.ts';
import type { Db } from '../index.ts';
import type { CalendarLink, Calendars } from './link.ts';

// Spec 05, E-21: the appointment row is written first (the exclusion constraint decides), then
// the Google event. The patient is confirmed only when both exist. Every write uses the event id
// derived from our appointment id, so a retry never duplicates. Each appointment goes to the calendar
// of its own professional (H-45).

const NAME_SEPARATOR = ' — ';

interface Target {
  tenantId: string;
  appointmentId: string;
}

async function eventOf(
  db: Db,
  { tenantId, appointmentId }: Target,
): Promise<{ event: CalendarEvent; professionalId: string }> {
  return db.withTenant(tenantId, async (tx) => {
    const row = await tx.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: { service: true, contact: true },
    });
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const event = {
      id: eventIdFor(row.id),
      // H-275: the person attended, as the panel shows: "Ana (marcado por Carlos)".
      summary: [
        withPeople(row.service.name, row.people),
        attendedLabel({ contact: row.contact.name, attendee: row.attendeeName }),
      ]
        .filter(Boolean)
        .join(NAME_SEPARATOR),
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      timeZone: tenant.timezone,
    };
    return { event, professionalId: row.professionalId };
  });
}

function mark(
  db: Db,
  target: Target,
  data: { calendarSync: CalendarSyncState; googleEventId?: string | null },
) {
  return db.withTenant(target.tenantId, (tx) =>
    tx.appointment.update({
      where: { id: target.appointmentId },
      data,
      include: { service: true, professional: true },
    }),
  );
}

/**
 * Writes the event for a new appointment. On failure the row stays, flagged "não sincronizado".
 * A professional without a calendar now (disconnected meanwhile): nothing to write.
 */
async function pushNew(
  db: Db,
  calendars: Calendars,
  target: Target,
): Promise<AppointmentView | null> {
  const { event, professionalId } = await eventOf(db, target);
  const link = calendars(professionalId);
  if (!link) return toView(await mark(db, target, { calendarSync: CalendarSyncState.none }));
  try {
    await link.provider.insert({ calendarId: link.calendarId, event });
  } catch (error) {
    await link.onFailure(error);
    return null;
  }
  const row = await mark(db, target, {
    calendarSync: CalendarSyncState.synced,
    googleEventId: event.id,
  });
  return toView(row);
}

/**
 * The booking is only confirmed once Google has the event. A replay of an earlier call (same
 * idempotency key) whose event never reached Google tries again with the same event id.
 */
export async function finishBook(
  db: Db,
  calendars: Calendars | undefined,
  { view, tenantId }: { view: AppointmentView; tenantId: string },
): Promise<AgendaResult<AppointmentView>> {
  if (
    !calendars ||
    view.calendarSync === CalendarSyncState.synced ||
    view.calendarSync === CalendarSyncState.none
  )
    return { ok: true, value: view };
  const pushed = await pushNew(db, calendars, { tenantId, appointmentId: view.id });
  return pushed ? { ok: true, value: pushed } : { ok: false, error: AgendaError.notSynced };
}

/** Deletes the appointment's event, if it has one. A failure is flagged and retried later. */
export async function removeEvent(db: Db, calendars: Calendars | undefined, target: Target) {
  if (!calendars) return;
  const row = await db.withTenant(target.tenantId, (tx) =>
    tx.appointment.findUnique({ where: { id: target.appointmentId } }),
  );
  const link: CalendarLink | undefined = row ? calendars(row.professionalId) : undefined;
  if (!row?.googleEventId || !link) return;
  try {
    await link.provider.delete({ calendarId: link.calendarId, eventId: row.googleEventId });
  } catch (error) {
    await link.onFailure(error);
    await mark(db, target, { calendarSync: CalendarSyncState.failed });
    return;
  }
  await mark(db, target, { calendarSync: CalendarSyncState.none, googleEventId: null });
}

/**
 * H-176: puts the event of a live appointment back when Google lost it. The deterministic id keeps
 * a repeat harmless; a deleted event keeps its id (an insert would answer 409), so it is restored
 * with an update. Returns false when it could not be written; the row is never touched.
 */
export async function restoreEvent(
  db: Db,
  calendars: Calendars,
  { target, deleted }: { target: Target; deleted: boolean },
): Promise<boolean> {
  const { event, professionalId } = await eventOf(db, target);
  const link = calendars(professionalId);
  if (!link) return false;
  const input = { calendarId: link.calendarId, event };
  try {
    await (deleted ? link.provider.update(input) : link.provider.insert(input));
  } catch (error) {
    await link.onFailure(error);
    return false;
  }
  return true;
}
