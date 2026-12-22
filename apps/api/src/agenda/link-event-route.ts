import { AgendaError, adoptCalendarEvent, type CalendarLink } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { HttpStatus } from '../http.ts';
import { AuditAction } from '../setup/audit.ts';
import { notFound, parsed } from '../setup/guarded.ts';
import { calendarOf, record, respond } from './booking-routes.ts';

// H-224 (owner, 22/12/2026): the professional links an event they created in Google ("pedro 19h")
// to a patient, and it becomes a real appointment (reminders, confirmation, reschedule by the
// assistant, no-show report). The event is read back from Google first: its id must exist on that
// professional's calendar, and its own times are the appointment's. Nothing is inserted in Google.

const PATH = '/api/agenda/link-event';
/** Google event ids: letters, digits, "_" (recurring instances) and "-"; it goes into a URL path. */
const EVENT_ID = /^[\w-]{1,1024}$/;

const linkSchema = z
  .object({
    professionalId: z.uuid(),
    eventId: z.string().regex(EVENT_ID),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    contactId: z.uuid(),
    serviceId: z.uuid(),
  })
  .strict()
  .refine((body) => new Date(body.startsAt) < new Date(body.endsAt));

type LinkBody = z.infer<typeof linkSchema>;

export function registerLinkEventRoute(app: FastifyInstance): void {
  app.post(PATH, { preHandler: requireTenant(Permission.agendaBook) }, linkEvent);
}

async function linkEvent(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, linkSchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const link = (await calendarOf(request, tenant))?.(body.professionalId);
  if (!link) return notFound(reply);
  const event = await eventOn(link, body);
  if (event === undefined)
    return reply.code(HttpStatus.conflict).send({ error: AgendaError.calendarUnavailable });
  if (!event) return notFound(reply);
  const result = await adoptCalendarEvent(request.server.db, {
    tenantId: tenant.tenantId,
    professionalId: body.professionalId,
    contactId: body.contactId,
    serviceId: body.serviceId,
    eventId: body.eventId,
    startsAt: event.start,
    endsAt: event.end,
    now: new Date(),
  });
  if (result.ok) await record(tenant, result.value.id, AuditAction.create);
  return respond(reply, result, HttpStatus.created);
}

/** The event with that id inside the given times; null when absent, undefined when unreadable. */
async function eventOn(link: CalendarLink, body: LinkBody) {
  const range = {
    calendarId: link.calendarId,
    from: new Date(body.startsAt),
    to: new Date(body.endsAt),
  };
  try {
    const events = (await link.provider.eventTitles?.(range)) ?? [];
    return events.find((one) => one.id === body.eventId) ?? null;
  } catch (error) {
    await link.onFailure(error);
    return undefined;
  }
}
