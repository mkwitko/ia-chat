import { busyOutsideOwn, type Interval } from '@app/core';
import { AppointmentStatus, type CalendarLink } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { tenantOf } from '../setup/guarded.ts';
import { rangeQuery, viewRange } from './view-routes.ts';

// Spec 10, "Agenda": Google's busy times, per professional, shown as "ocupado" with no details
// (the scope is freebusy only). A separate call so a slow Google never holds the agenda: any
// failure or a reply past the deadline just leaves the blocks out; a dead token is marked for
// reconnecting by the link, and the screen's banner says so.

const BUSY_PATH = '/api/agenda/google-busy';
/** Above the Google client's own 4 s, so a token refresh plus the query still fit. */
const DEADLINE_MS = 6_000;

interface Owner {
  id: string;
  link: CalendarLink;
}

export function registerBusyRoute(app: FastifyInstance): void {
  app.get(BUSY_PATH, { preHandler: requireTenant(Permission.agendaRead) }, googleBusy);
}

async function googleBusy(request: FastifyRequest, reply: FastifyReply) {
  const query = rangeQuery.safeParse(request.query);
  if (!query.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const tenant = tenantOf(request);
  const calendars = await request.server.calendar.resolve(tenant.tenantId);
  if (!calendars) return { busy: [] };
  const { range, owners, own } = await tenant.withTenant(async (tx) => {
    const range = await viewRange(tx, { tenantId: tenant.tenantId, ...query.data });
    const professionals = await tx.professional.findMany({ select: { id: true } });
    const own = await tx.appointment.findMany({
      where: {
        status: { not: AppointmentStatus.cancelled },
        startsAt: { lt: range.end },
        endsAt: { gt: range.start },
      },
      select: { professionalId: true, startsAt: true, endsAt: true },
    });
    const owners = professionals.flatMap(({ id }) => {
      const link = calendars(id);
      return link ? [{ id, link }] : [];
    });
    return { range, owners, own };
  });
  const window = { from: range.start, to: range.end };
  const lists = await Promise.all(
    owners.map(async (owner) => {
      const mine = own
        .filter((row) => row.professionalId === owner.id)
        .map((row) => ({ start: row.startsAt, end: row.endsAt }));
      const busy = busyOutsideOwn(await busyOf(owner, window), mine);
      return busy.map((one) => ({
        professionalId: owner.id,
        startsAt: one.start,
        endsAt: one.end,
      }));
    }),
  );
  return { busy: lists.flat() };
}

/** The calendar's busy times, or none when Google fails, is revoked or is too slow. */
function busyOf({ link }: Owner, window: { from: Date; to: Date }): Promise<Interval[]> {
  // Caught here, not after the race: a reply that loses to the deadline must not go unhandled.
  const call = link.provider
    .freeBusy({ calendarId: link.calendarId, ...window })
    .catch(async (error: unknown) => {
      await link.onFailure(error).catch(() => undefined);
      return [];
    });
  const late = new Promise<Interval[]>((resolve) => {
    setTimeout(resolve, DEADLINE_MS, []).unref();
  });
  return Promise.race([call, late]);
}
