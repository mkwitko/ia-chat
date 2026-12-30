import { CRM_TAG_MAX_LENGTH, Feature } from '@app/core';
import {
  ConsentActor,
  ConsentCategory,
  ConsentKind,
  ConsentSource,
  ContactOrigin,
  LostReason,
  ManualStageError,
  PipelineStage,
  featureEnabledIn,
  recordConsent,
  setManualStage,
} from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { listCustomers, readCustomer } from './customers-view.ts';
import { registerCrmRoutes } from './crm-routes.ts';
import { registerPackageRoutes } from './packages-routes.ts';
import { registerPreferenceRoutes } from './preferences-routes.ts';
import { registerReadingRoutes } from './readings-routes.ts';
import { registerReturningRoutes } from './returning-routes.ts';

// Spec 10, "Clientes". Reading is for any member; changing needs the agenda-booking permission.

const PATH = '/api/customers';
const ITEM_PATH = '/api/customers/:id';
const ENTITY = 'contact';
const MAX_QUERY = 80;
const MAX_NAME = 120;
const MAX_REF = 60;
const MAX_EMAIL = 254;

const idParams = z.object({ id: z.uuid() });
const listQuery = z.object({
  q: z.string().trim().max(MAX_QUERY).default(''),
  stage: z.enum(PipelineStage).optional(),
  tag: z.string().trim().min(1).max(CRM_TAG_MAX_LENGTH).optional(),
});
const editSchema = z
  .object({
    name: z.string().trim().min(1).max(MAX_NAME).optional(),
    origin: z.enum(ContactOrigin).optional(),
    originRef: z.string().trim().max(MAX_REF).nullable().optional(),
    /** H-82: empty string clears it. */
    email: z
      .union([z.literal(''), z.string().trim().toLowerCase().max(MAX_EMAIL).pipe(z.email())])
      .optional(),
  })
  .strict();
/** Only "perdido" is set by hand; `stage: null` returns to the automatic status. */
const stageSchema = z
  .object({
    stage: z.literal(PipelineStage.lost).nullable(),
    lostReason: z.enum(LostReason).optional(),
  })
  .strict();
// Only the client brings consent back (by writing "voltar"); the owner can only record an opt-out.
const consentSchema = z.object({ kind: z.literal(ConsentKind.opt_out) }).strict();

export function registerCustomerRoutes(app: FastifyInstance): void {
  const read = { preHandler: requireTenant(Permission.customersRead) };
  const change = { preHandler: requireTenant(Permission.customersUpdate) };
  app.get(PATH, read, list);
  app.get(ITEM_PATH, read, detail);
  app.patch(ITEM_PATH, change, edit);
  app.post(`${ITEM_PATH}/stage`, change, setStage);
  app.post(`${ITEM_PATH}/consent`, change, setConsent);
  registerCrmRoutes(app);
  registerPackageRoutes(app);
  registerPreferenceRoutes(app);
  registerReadingRoutes(app);
  registerReturningRoutes(app);
}

function list(request: FastifyRequest, reply: FastifyReply) {
  const query = listQuery.safeParse(request.query);
  if (!query.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const crm = await featureEnabledIn(tx, tenant.tenantId, Feature.crm);
    // The tag filter belongs to the CRM feature (H-58).
    if (query.data.tag && !crm)
      return reply.code(HttpStatus.forbidden).send({ error: ErrorCode.featureOff });
    return listCustomers(tx, { ...query.data, crm, now: new Date() });
  });
}

async function detail(request: FastifyRequest, reply: FastifyReply) {
  const params = idParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const found = await tenant.withTenant(async (tx) => {
    const crm = await featureEnabledIn(tx, tenant.tenantId, Feature.crm);
    return readCustomer(tx, params.data.id, { crm, now: new Date() });
  });
  return found ?? notFound(reply);
}

async function edit(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, editSchema);
  const params = idParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const changed = await tenant.withTenant(async (tx) => {
    const found = await tx.contact.count({ where: { id: params.data.id } });
    if (found === 0) return false;
    await tx.contact.update({
      where: { id: params.data.id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.origin ? { origin: body.origin } : {}),
        ...(body.originRef === undefined ? {} : { originRef: body.originRef }),
        ...(body.email === undefined ? {} : { email: body.email || null }),
      },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: params.data.id,
      action: AuditAction.update,
      // The log is append-only and outlives the record: which fields changed, never the values.
      after: { changed: Object.keys(body) },
    });
    return true;
  });
  return changed ? { updated: true } : notFound(reply);
}

async function setStage(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, stageSchema);
  const params = idParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const result = await tenant.withTenant(async (tx) => {
    const done = await setManualStage(tx, {
      tenantId: tenant.tenantId,
      contactId: params.data.id,
      userId: tenant.userId,
      now: new Date(),
      ...body,
    });
    if (done !== null && done !== ManualStageError.lostNeedsReason)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: params.data.id,
        action: AuditAction.update,
        after: { stage: body.stage, lostReason: body.lostReason ?? null },
      });
    return done;
  });
  if (result === null) return notFound(reply);
  if (result === ManualStageError.lostNeedsReason)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  return { stage: result };
}

async function setConsent(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, consentSchema);
  const params = idParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const done = await tenant.withTenant(async (tx) => {
    const recorded = await recordConsent(tx, {
      tenantId: tenant.tenantId,
      contactId: params.data.id,
      kind: body.kind,
      category: ConsentCategory.all,
      source: ConsentSource.owner_panel,
      actor: { type: ConsentActor.user, id: tenant.userId },
      now: new Date(),
    });
    if (recorded)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: params.data.id,
        action: AuditAction.update,
        after: { consent: body.kind },
      });
    return recorded;
  });
  return done ? { recorded: true } : notFound(reply);
}
