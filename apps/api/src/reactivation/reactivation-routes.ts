import type { ChannelSendTemplate } from '@app/channels';
import {
  Feature,
  MARKETING_MILLI_CENTS,
  REACTIVATION_DEFAULT_DAYS,
  REACTIVATION_LIST_LIMIT,
  REACTIVATION_MAX_DAYS,
  REACTIVATION_MIN_DAYS,
} from '@app/core';
import { featureStateIn, reactivationCandidates, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission, type PermissionRequest } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireFeature } from '../features/feature-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { sendBatch } from './send.ts';

// H-57 (spec 10, "Reativar clientes"): the list the owner reviews and the one-tap send. Nothing
// goes out on its own. The screen's on/off is the feature `reactivation` in Recursos.
// GET -> { inactiveDays, defaultDays, unitMilliCents, limit, candidates: [...], feature }
// PUT /settings { inactiveDays } ; POST /send { contactIds } -> counts per outcome

const PATH = '/api/reactivation';
const ENTITY = 'reactivation';

const settingsSchema = z
  .object({ inactiveDays: z.int().min(REACTIVATION_MIN_DAYS).max(REACTIVATION_MAX_DAYS) })
  .strict();
const sendSchema = z
  .object({ contactIds: z.array(z.uuid()).min(1).max(REACTIVATION_LIST_LIMIT) })
  .strict();

export interface ReactivationDeps {
  sendTemplate: ChannelSendTemplate;
}

export function registerReactivationRoutes(app: FastifyInstance, deps: ReactivationDeps): void {
  const gate = (permission: PermissionRequest) => ({
    preHandler: [requireTenant(permission), requireFeature(Feature.reactivation)],
  });
  app.get(PATH, gate(Permission.agendaRead), read);
  app.put(`${PATH}/settings`, gate(Permission.agendaBook), saveSettings);
  app.post(`${PATH}/send`, gate(Permission.agendaBook), (request, reply) =>
    send(request, reply, deps),
  );
}

async function viewIn(tx: Tx, tenantId: string) {
  const { reactivationDays } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { reactivationDays: true },
  });
  const found = await reactivationCandidates(tx, {
    now: new Date(),
    inactiveDays: reactivationDays,
  });
  const contacts = await tx.contact.findMany({
    where: { id: { in: found.map((candidate) => candidate.contactId) } },
    select: { id: true, phoneE164: true },
  });
  const phones = new Map(contacts.map((contact) => [contact.id, contact.phoneE164]));
  return {
    inactiveDays: reactivationDays,
    defaultDays: REACTIVATION_DEFAULT_DAYS,
    unitMilliCents: MARKETING_MILLI_CENTS,
    limit: REACTIVATION_LIST_LIMIT,
    candidates: found.map((candidate) => ({
      id: candidate.contactId,
      name: candidate.name,
      phone: phones.get(candidate.contactId) ?? null,
      lastVisitAt: candidate.lastVisitAt,
    })),
    feature: await featureStateIn(tx, tenantId, Feature.reactivation),
  };
}

async function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant((tx) => viewIn(tx, tenant.tenantId));
}

async function saveSettings(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, settingsSchema);
  if (!input) return reply;
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    await tx.tenant.update({
      where: { id: tenant.tenantId },
      data: { reactivationDays: body.inactiveDays },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      after: body,
    });
    return viewIn(tx, tenant.tenantId);
  });
}

async function send(request: FastifyRequest, reply: FastifyReply, deps: ReactivationDeps) {
  const input = parsed(request, reply, sendSchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const counts = await sendBatch(tenant, { ...deps, contactIds: [...new Set(body.contactIds)] });
  await tenant.withTenant((tx) =>
    audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.create,
      after: counts,
    }),
  );
  request.log.info(counts, 'reactivation send done'); // counts only, never a name or a text
  return counts;
}
