import {
  DayPeriod,
  removeWaitlistEntry,
  updateWaitlistPreferences,
  waitlistBetween,
  type Tx,
} from '@app/db';
import * as z from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { idParams } from './schemas.ts';

// M-09 (spec 10, "Agenda"): the waitlist shows per day in the agenda; the owner can take a
// client off it. Entries come from the assistant (entrar_lista_de_espera), never from here.

const ITEM_PATH = '/api/agenda/waitlist/:id';
const ENTITY = 'waitlist_entry';

const MAX_PERIODS = Object.keys(DayPeriod).length;
const SUNDAY = 0;
const SATURDAY = 6;
const WEEK_LENGTH = 7;

/** H-171: what the entry accepts; empty means any. Weekdays 0 = Sunday. */
const preferencesSchema = z
  .object({
    periods: z.array(z.enum(DayPeriod)).max(MAX_PERIODS),
    weekdays: z.array(z.int().min(SUNDAY).max(SATURDAY)).max(WEEK_LENGTH),
  })
  .strict();

export function registerWaitlistRoutes(app: FastifyInstance): void {
  app.delete(ITEM_PATH, { preHandler: requireTenant(Permission.agendaBook) }, removeOne);
  app.patch(ITEM_PATH, { preHandler: requireTenant(Permission.agendaBook) }, editOne);
}

/**
 * What the agenda view adds to its range: who waits for which service, between when, which
 * periods and days they accept, first come first (the order offers follow, H-131), and the slot
 * their open offer holds now.
 */
export async function waitlistView(tx: Tx, range: { start: Date; end: Date }) {
  const rows = await waitlistBetween(tx, range);
  return rows.map((row) => ({
    id: row.id,
    serviceName: row.service.name,
    patientName: row.contact.name,
    patientPhone: row.contact.phoneE164,
    windowStart: row.windowStart,
    windowEnd: row.windowEnd,
    periods: row.periods,
    weekdays: row.weekdays,
    since: row.createdAt,
    offer: row.offers[0] ?? null,
  }));
}

async function removeOne(request: FastifyRequest, reply: FastifyReply) {
  const params = idParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const removed = await tenant.withTenant(async (tx) => {
    const done = await removeWaitlistEntry(tx, params.data.id);
    if (done)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: params.data.id,
        action: AuditAction.archive,
      });
    return done;
  });
  if (!removed) return notFound(reply);
  return { id: params.data.id };
}

async function editOne(request: FastifyRequest, reply: FastifyReply) {
  const params = idParams.safeParse(request.params);
  const input = parsed(request, reply, preferencesSchema);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const saved = await tenant.withTenant(async (tx) => {
    const done = await updateWaitlistPreferences(tx, params.data.id, body);
    if (done)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: params.data.id,
        action: AuditAction.update,
      });
    return done;
  });
  if (!saved) return notFound(reply);
  return { id: params.data.id, ...body };
}
