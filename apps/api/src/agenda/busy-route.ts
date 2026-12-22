import {
  busyBlocks,
  busyOutsideOwn,
  suggestContact,
  type Interval,
  type NamedContact,
  type TitledInterval,
} from '@app/core';
import { AppointmentStatus, type CalendarLink } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { tenantOf } from '../setup/guarded.ts';
import { rangeQuery, viewRange } from './view-routes.ts';

// Spec 10, "Agenda": Google's busy times, per professional. Owner, 02/12/2026: each block also
// is split into the events behind it, one block per event with its title (events.list on the chosen calendar, scope
// `calendar.events.owned`), shown on the panel only; titles never go to logs or to the model.
// freeBusy still decides what is busy; without titles the block stays "Ocupado". A separate call so a slow Google never holds the agenda: any
// failure or a reply past the deadline just leaves the blocks out; a dead token is marked for
// reconnecting by the link, and the screen's banner says so.
// H-224: a titled block carries its Google event id and the one patient its title names, if any,
// so the professional links it to that patient in one tap.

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
  const lists = await Promise.all(owners.map((owner) => blocksOf(owner, window, own)));
  const blocks = lists.flat();
  const contacts = blocks.some((block) => block.title) ? await namedContacts(tenant) : [];
  return {
    busy: blocks.map((block) => ({
      ...block,
      suggestion: block.title ? suggestionOf(block.title, contacts) : null,
    })),
  };
}

/** ponytail: every named contact per call; a name index when a tenant has thousands. */
async function namedContacts(tenant: TenantContext): Promise<NamedContact[]> {
  const rows = await tenant.withTenant((tx) =>
    tx.contact.findMany({
      where: { name: { not: null }, personal: false },
      select: { id: true, name: true },
    }),
  );
  return rows.flatMap(({ id, name }) => (name ? [{ id, name }] : []));
}

function suggestionOf(title: string, contacts: readonly NamedContact[]) {
  const found = suggestContact(title, contacts);
  return found ? { contactId: found.id, name: found.name } : null;
}

interface OwnRow {
  professionalId: string;
  startsAt: Date;
  endsAt: Date;
}

/** One professional's blocks: Google's busy times minus our own appointments, one per event. */
async function blocksOf(owner: Owner, window: { from: Date; to: Date }, own: OwnRow[]) {
  const mine = own
    .filter((row) => row.professionalId === owner.id)
    .map((row) => ({ start: row.startsAt, end: row.endsAt }));
  const [found, titled] = await Promise.all([busyOf(owner, window), titlesOf(owner, window)]);
  return busyOutsideOwn(found, mine)
    .flatMap((one) => busyBlocks(one, titled))
    .map((block) => ({
      professionalId: owner.id,
      startsAt: block.start,
      endsAt: block.end,
      title: block.title,
      eventId: block.eventId,
      color: block.color,
    }));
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
  return beforeDeadline(call);
}

/** Event titles to label the blocks; none on any failure (freeBusy already reports those). */
function titlesOf({ link }: Owner, window: { from: Date; to: Date }): Promise<TitledInterval[]> {
  const call = link.provider.eventTitles?.({ calendarId: link.calendarId, ...window });
  return beforeDeadline(call?.catch(() => []) ?? Promise.resolve([]));
}

function beforeDeadline<T>(call: Promise<T[]>): Promise<T[]> {
  const late = new Promise<T[]>((resolve) => {
    setTimeout(resolve, DEADLINE_MS, []).unref();
  });
  return Promise.race([call, late]);
}
