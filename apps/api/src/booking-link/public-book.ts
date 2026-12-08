import {
  AgendaError,
  AgendaFailure,
  AppointmentCreator,
  bookAppointment,
  cancelAppointment,
  requiresPrepayment,
  type Calendars,
} from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import {
  calendarFor,
  isOpen,
  linkNotFound,
  linkSlots,
  openLink,
  patientService,
  tokenSchema,
  type Opened,
} from './lookup.ts';

// H-83: the client taps a slot. The slot must be one the link shows now (same computation as
// the panel and the assistant), then the booking goes through the shared bookAppointment: same
// exclusion constraint, idempotency, Google event, confirmation and reminders.

const KEY_PREFIX = 'link';
export const DEPOSIT_REQUIRED = 'deposit_required';

const bookBody = tokenSchema
  .extend({
    key: z.uuid(),
    serviceId: z.uuid(),
    startsAt: z.iso.datetime({ offset: true }),
    professionalId: z.uuid().optional(),
  })
  .strict();
type BookBody = z.infer<typeof bookBody>;

type SlotPick = { slot: { professionalId: string } } | { refusal: string } | null;

/** The slot as the link shows it now, or why it cannot be booked from the link. */
async function pickSlot(
  request: FastifyRequest,
  { opened, body, calendar }: { opened: Opened; body: BookBody; calendar: Calendars | undefined },
): Promise<SlotPick> {
  const startsAt = new Date(body.startsAt);
  return request.server.db.withTenant(opened.tenantId, async (tx) => {
    const service = await patientService(tx, body.serviceId);
    if (!service) return null;
    if (await requiresPrepayment(tx, { tenantId: opened.tenantId, service }))
      return { refusal: DEPOSIT_REQUIRED };
    const slots = await linkSlots(tx, {
      serviceId: service.id,
      durationMinutes: service.durationMinutes,
      calendar,
      now: new Date(),
      day: startsAt,
    });
    const slot = slots.find(
      (one) =>
        one.start.getTime() === startsAt.getTime() &&
        (!body.professionalId || one.professionalId === body.professionalId),
    );
    return slot ? { slot } : { refusal: AgendaError.slotTaken };
  });
}

export async function bookThroughLink(request: FastifyRequest, reply: FastifyReply) {
  const opened = await openLink(request);
  const body = bookBody.safeParse(request.body);
  if (!opened || !body.success) return linkNotFound(reply);
  if (!isOpen(opened.link, new Date()))
    return reply.code(HttpStatus.gone).send({ error: ErrorCode.linkClosed });
  const calendar = await calendarFor(request, opened.tenantId);
  const picked = await pickSlot(request, { opened, body: body.data, calendar }).catch(
    (error: unknown) => {
      if (error instanceof AgendaFailure) return { refusal: error.code };
      throw error;
    },
  );
  if (!picked) return linkNotFound(reply);
  if ('refusal' in picked) return reply.code(HttpStatus.conflict).send({ error: picked.refusal });
  return book(request, reply, { opened, body: body.data, calendar, picked });
}

interface Booking {
  opened: Opened;
  body: BookBody;
  calendar: Calendars | undefined;
  picked: { slot: { professionalId: string } };
}

async function book(request: FastifyRequest, reply: FastifyReply, booking: Booking) {
  const { opened, body, calendar, picked } = booking;
  const { tenantId, link } = opened;
  const db = request.server.db;
  const now = new Date();
  const result = await bookAppointment(db, {
    tenantId,
    contactId: link.contactId,
    serviceId: body.serviceId,
    professionalId: picked.slot.professionalId,
    startsAt: new Date(body.startsAt),
    key: `${KEY_PREFIX}:${body.key}`,
    createdBy: AppointmentCreator.link,
    now,
    calendar,
  });
  if (!result.ok) return reply.code(HttpStatus.conflict).send({ error: result.error });
  // One live booking per link: only the state read above is replaced, so a second booking in
  // a race finds nothing to update and is undone.
  const { count } = await db.withTenant(tenantId, (tx) =>
    tx.bookingLink.updateMany({
      where: { id: link.id, appointmentId: link.appointmentId },
      data: { appointmentId: result.value.id },
    }),
  );
  if (count === 0) {
    // Our own undo, not the client's cancellation: the notice window does not apply.
    await cancelAppointment(db, {
      tenantId,
      contactId: link.contactId,
      appointmentId: result.value.id,
      createdBy: AppointmentCreator.human,
      now,
      calendar,
    });
    return reply.code(HttpStatus.gone).send({ error: ErrorCode.linkClosed });
  }
  const { startsAt, serviceName, professionalName } = result.value;
  return reply
    .code(HttpStatus.created)
    .send({ booked: { startsAt, serviceName, professionalName } });
}
