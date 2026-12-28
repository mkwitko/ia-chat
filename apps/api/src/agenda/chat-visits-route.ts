import { attendedLabel, localMoment, withPeople } from '@app/core';
import { AppointmentStatus, waitlistBetween, type Tx } from '@app/db';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { tenantOf } from '../setup/guarded.ts';

// H-287: for the settings chat, the live appointments around today and who waits for a slot, on
// the clinic's wall clock. The code reads it to find what the owner means; it never goes to the
// model. GET /api/agenda/visits -> { visits, waitlist }

const PATH = '/api/agenda/visits';
const MS_PER_DAY = 86_400_000;
/** Late "compareceu" marks, and bookings ahead. */
const DAYS_BACK = 14;
const DAYS_AHEAD = 120;

export function registerChatVisitsRoute(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.agendaRead) }, list);
}

function list(request: FastifyRequest) {
  const tenant = tenantOf(request);
  const now = new Date();
  return tenant.withTenant(async (tx) => {
    const { timezone } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { timezone: true },
    });
    const start = new Date(now.getTime() - DAYS_BACK * MS_PER_DAY);
    const end = new Date(now.getTime() + DAYS_AHEAD * MS_PER_DAY);
    const waiting = await waitlistBetween(tx, { start: now, end });
    return {
      visits: await visitsBetween(tx, { start, end, now, timezone }),
      waitlist: waiting.map(({ id, contactId, contact, service }) => ({
        id,
        contactId,
        who: contact.name ?? contact.phoneE164 ?? '',
        service: service.name,
      })),
    };
  });
}

interface Range {
  start: Date;
  end: Date;
  now: Date;
  timezone: string;
}

async function visitsBetween(tx: Tx, { start, end, now, timezone }: Range) {
  const rows = await tx.appointment.findMany({
    where: { status: { not: AppointmentStatus.cancelled }, startsAt: { gte: start, lt: end } },
    include: {
      service: { select: { name: true } },
      contact: { select: { name: true, phoneE164: true } },
    },
    orderBy: { startsAt: 'asc' },
  });
  return rows.map((row) => ({
    id: row.id,
    contactId: row.contactId,
    who:
      attendedLabel({ contact: row.contact.name, attendee: row.attendeeName }) ??
      row.contact.phoneE164 ??
      '',
    attendee: row.attendeeName !== null,
    serviceId: row.serviceId,
    service: withPeople(row.service.name, row.people),
    professionalId: row.professionalId,
    ...localMoment(row.startsAt.toISOString(), timezone),
    started: row.startsAt <= now,
    status: row.status,
  }));
}
