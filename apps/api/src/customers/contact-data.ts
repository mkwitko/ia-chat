import { AppointmentStatus, ScheduledMessageState, WaitlistStatus, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';
import { exportText } from './contact-export.ts';
import { eraseContent, EraseOutcome, type EraseStore } from './erase-messages.ts';

// H-254 (LGPD art. 18): what the professional needs to answer a client who asks for a copy of the
// data or for the end of it. Owner and professional only, both audited without any content.
// GET    /api/customers/:id/export -> { text }
// DELETE /api/customers/:id        -> { erased }; 409 while an appointment is still to come

const ITEM_PATH = '/api/customers/:id';
const EXPORT_PATH = `${ITEM_PATH}/export`;
const ENTITY = 'contact';
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];
const params = z.object({ id: z.uuid() });

export function registerContactDataRoutes(app: FastifyInstance, store: EraseStore): void {
  app.get(EXPORT_PATH, { preHandler: requireTenant(Permission.customersExport) }, exportOne);
  app.delete(ITEM_PATH, { preHandler: requireTenant(Permission.agendaManage) }, (request, reply) =>
    eraseOne(request, reply, store),
  );
}

async function exportOne(request: FastifyRequest, reply: FastifyReply) {
  const ids = params.safeParse(request.params);
  if (!ids.success) return notFound(reply);
  const tenant = tenantOf(request);
  const text = await tenant.withTenant(async (tx) => {
    const found = await exportText(tx, tenant.tenantId, ids.data.id);
    if (found)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: ids.data.id,
        action: AuditAction.export,
      });
    return found;
  });
  return text === null ? notFound(reply) : { text };
}

async function eraseOne(request: FastifyRequest, reply: FastifyReply, store: EraseStore) {
  const ids = params.safeParse(request.params);
  if (!ids.success) return notFound(reply);
  const tenant = tenantOf(request);
  const contactId = ids.data.id;
  const upcoming = await tenant.withTenant((tx) =>
    tx.appointment.count({
      where: { contactId, status: { in: LIVE }, startsAt: { gt: new Date() } },
    }),
  );
  if (upcoming > 0) return reply.code(HttpStatus.conflict).send({ error: ErrorCode.hasUpcoming });
  const outcome = await eraseContent(tenant, contactId, store);
  if (outcome === EraseOutcome.missing) return notFound(reply);
  if (outcome === EraseOutcome.noStore)
    return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.notFound });
  await tenant.withTenant((tx) => eraseRecord(tx, tenant, contactId));
  return { erased: true };
}

/** Appointments, packages, charges and consent stay (financial and audit records), with no name. */
async function eraseRecord(tx: Tx, tenant: TenantContext, contactId: string): Promise<void> {
  const { bsuid, phoneE164 } = await tx.contact.findUniqueOrThrow({ where: { id: contactId } });
  const same = [...(bsuid ? [{ bsuid }] : []), ...(phoneE164 ? [{ phoneE164 }] : [])];
  await tx.importContact.deleteMany({ where: { OR: same } });
  await tx.appointment.updateMany({ where: { contactId }, data: { attendeeName: null } });
  await tx.bookingLink.deleteMany({ where: { contactId } });
  await tx.slotWaitlistEntry.updateMany({
    where: { contactId, status: WaitlistStatus.waiting },
    data: { status: WaitlistStatus.removed },
  });
  await tx.scheduledMessage.updateMany({
    where: { contactId, state: ScheduledMessageState.scheduled },
    data: { state: ScheduledMessageState.cancelled },
  });
  const now = new Date();
  await tx.contact.update({
    where: { id: contactId },
    data: { ...BLANK, ...marker(contactId, now) },
  });
  await audit(tx, tenant, { entity: ENTITY, entityId: contactId, action: AuditAction.erase });
}

const BLANK = {
  phoneE164: null,
  phoneKey: null,
  name: null,
  document: null,
  birthDate: null,
  email: null,
  heardFrom: null,
  originRef: null,
  notes: null,
  callName: null,
  preferredPeriod: null,
  preferredWeekdays: [],
  returningClient: false,
  tags: [],
};

/** A contact needs one identity in the database: this one leads to nobody and receives nothing. */
const marker = (contactId: string, now: Date) => ({
  bsuid: `erased:${contactId}`,
  optOutAt: now,
  erasedAt: now,
});
