import { BOOKING_LINK_DAYS, readLinkToken } from '@app/core';
import {
  findBookingLink,
  liveBooking,
  loadScope,
  localDayRange,
  slotsAcross,
  type Calendars,
  type FoundLink,
  type Tx,
} from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';

// H-83: what every public call of the booking link shares: the token from the body (never a
// path or a query a log line keeps), the link it opens and the free slots of the link's window.

const MAX_TOKEN = 128;
export const tokenSchema = z.object({ token: z.string().max(MAX_TOKEN) });

export interface Opened {
  tenantId: string;
  link: FoundLink;
}

export async function openLink(request: FastifyRequest): Promise<Opened | null> {
  const body = tokenSchema.safeParse(request.body);
  const parsed = body.success ? readLinkToken(body.data.token) : null;
  if (!parsed) return null;
  const link = await request.server.db.withTenant(parsed.tenantId, (tx) =>
    findBookingLink(tx, parsed.secret),
  );
  return link ? { tenantId: parsed.tenantId, link } : null;
}

/** Open: not expired and nothing live booked through it. */
export const isOpen = (link: FoundLink, now: Date) => link.expiresAt > now && !liveBooking(link);

export const linkNotFound = (reply: FastifyReply) =>
  reply.code(HttpStatus.notFound).send({ error: ErrorCode.notFound });

export function calendarFor(request: FastifyRequest, tenantId: string) {
  return request.server.calendar.resolve(tenantId).then((link) => link ?? undefined);
}

export interface SlotQuery {
  serviceId: string;
  /** H-131: the link's client; a waitlist offer open for someone else holds its slot. */
  contactId: string;
  durationMinutes: number;
  calendar: Calendars | undefined;
  now: Date;
  /** One local day (the booking's); absent: the whole 14-day window. */
  day?: Date;
}

/** The same free slots the panel and the assistant offer (Google busy times included). */
export async function linkSlots(tx: Tx, query: SlotQuery) {
  if ((await tx.professional.count()) === 0) return [];
  const { timezone } = await loadScope(tx);
  const { now } = query;
  const window = query.day
    ? localDayRange(query.day, timezone)
    : { start: now, end: localDayRange(now, timezone, BOOKING_LINK_DAYS - 1).end };
  return slotsAcross(tx, {
    serviceId: query.serviceId,
    timezone,
    durationMinutes: query.durationMinutes,
    calendar: query.calendar,
    from: window.start > now ? window.start : now,
    to: window.end,
    now,
    forContactId: query.contactId,
  });
}

/** A service the client may book from the link: active and shown to patients. */
export function patientService(tx: Tx, serviceId: string) {
  return tx.service.findFirst({ where: { id: serviceId, active: true, visibleToPatient: true } });
}
