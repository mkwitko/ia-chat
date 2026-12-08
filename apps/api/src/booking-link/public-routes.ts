import { parsePolicy } from '@app/core';
import {
  AgendaFailure,
  ChannelStatus,
  liveBooking,
  loadPrepaymentSettings,
  prepaymentOf,
  requiresPrepayment,
  type Tx,
} from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import { createTurnLimiter } from '../simulator/turn-limiter.ts';
import { bookThroughLink } from './public-book.ts';
import {
  calendarFor,
  isOpen,
  linkNotFound,
  linkSlots,
  openLink,
  patientService,
  tokenSchema,
} from './lookup.ts';

// H-83: the client's side of the booking link, without login. The link is the credential:
// one contact, BOOKING_LINK_TTL_DAYS, one live booking. Rate-limited per address. Nothing
// here logs the token or the client's data.
// POST /api/booking-link/view  { token } -> { business, timezone, whatsapp, services, booked, state }
// POST /api/booking-link/slots { token, serviceId } -> { slots }
// POST /api/booking-link/book  { token, key, serviceId, startsAt, professionalId? } -> { booked }

const VIEW_PATH = '/api/booking-link/view';
const SLOTS_PATH = '/api/booking-link/slots';
const BOOK_PATH = '/api/booking-link/book';
/** Calls per address and hour: a page view, a few services, a booking, with room to spare. */
const CALLS_PER_HOUR = 120;

export const LinkState = { open: 'open', closed: 'closed' } as const;

const slotsBody = tokenSchema.extend({ serviceId: z.uuid() }).strict();

export function registerBookingLinkPublicRoutes(app: FastifyInstance) {
  const limiter = createTurnLimiter(Date.now, CALLS_PER_HOUR);
  const limited =
    (handler: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>) =>
    (request: FastifyRequest, reply: FastifyReply) =>
      limiter.take(request.ip)
        ? handler(request, reply)
        : reply.code(HttpStatus.tooManyRequests).send({ error: ErrorCode.rateLimited });
  app.post(VIEW_PATH, limited(show));
  app.post(SLOTS_PATH, limited(freeSlots));
  app.post(BOOK_PATH, limited(bookThroughLink));
}

async function businessOf(tx: Tx, tenantId: string) {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { name: true, timezone: true, specialtyPolicy: { select: { rules: true } } },
  });
  const pricesForbidden = parsePolicy(tenant.specialtyPolicy?.rules).pricesForbidden;
  const [services, channel, prepayment] = await Promise.all([
    tx.service.findMany({
      where: { active: true, visibleToPatient: true },
      orderBy: { name: 'asc' },
    }),
    tx.channel.findFirst({
      where: { status: ChannelStatus.connected, displayPhone: { not: null } },
      select: { displayPhone: true },
    }),
    loadPrepaymentSettings(tx, tenantId),
  ]);
  return {
    business: tenant.name,
    timezone: tenant.timezone,
    whatsapp: channel?.displayPhone ?? null,
    services: services.map((service) => ({
      id: service.id,
      name: service.name,
      minutes: service.durationMinutes,
      // The specialty policy may forbid prices (spec 11): then none goes to the page.
      priceCents: pricesForbidden ? null : service.priceCents,
      // H-52, H-85: a service whose slot waits for a payment is booked on WhatsApp.
      deposit: prepaymentOf(prepayment, service)?.required ?? false,
    })),
  };
}

async function show(request: FastifyRequest, reply: FastifyReply) {
  const opened = await openLink(request);
  if (!opened) return linkNotFound(reply);
  const { tenantId, link } = opened;
  const view = await request.server.db.withTenant(tenantId, (tx) => businessOf(tx, tenantId));
  const booked = liveBooking(link);
  return {
    ...view,
    booked: booked ? { startsAt: booked.startsAt, serviceName: booked.service.name } : null,
    state: isOpen(link, new Date()) ? LinkState.open : LinkState.closed,
  };
}

async function freeSlots(request: FastifyRequest, reply: FastifyReply) {
  const opened = await openLink(request);
  const body = slotsBody.safeParse(request.body);
  if (!opened || !body.success) return linkNotFound(reply);
  const { tenantId, link } = opened;
  const now = new Date();
  if (!isOpen(link, now)) return reply.code(HttpStatus.gone).send({ error: ErrorCode.linkClosed });
  const calendar = await calendarFor(request, tenantId);
  const slots = await request.server.db
    .withTenant(tenantId, async (tx) => {
      const service = await patientService(tx, body.data.serviceId);
      if (!service || (await requiresPrepayment(tx, { tenantId, service }))) return null;
      const { durationMinutes } = service;
      return linkSlots(tx, { serviceId: service.id, durationMinutes, calendar, now });
    })
    .catch((error: unknown) => {
      // Google could not be read: no slots are offered (A-13).
      if (error instanceof AgendaFailure) return error;
      throw error;
    });
  if (slots instanceof AgendaFailure)
    return reply.code(HttpStatus.conflict).send({ error: slots.code });
  if (!slots) return linkNotFound(reply);
  return {
    slots: slots.map((slot) => ({
      startsAt: slot.start,
      endsAt: slot.end,
      professionalId: slot.professionalId,
      professionalName: slot.professionalName,
    })),
  };
}
