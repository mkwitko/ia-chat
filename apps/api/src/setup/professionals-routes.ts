import { canAddProfessional, PlanId, type BillingProvider } from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { providerFailed } from '../billing/failures.ts';
import { repriceTeam, TeamPriceFailure } from '../billing/team-price.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from './audit.ts';
import { notFound, parsed, tenantOf } from './guarded.ts';

// M-04: who serves in the business. Each professional has their own agenda (spec 05, "Agenda por
// profissional"); how many fit depends on the plan (only Clínica has more than one).

const PATH = '/api/professionals';
const ITEM_PATH = '/api/professionals/:id';
const ENTITY = 'professional';
const MAX_NAME = 120;
const SELECT = { id: true, name: true } as const;
const FIRST = { orderBy: { createdAt: 'asc' }, select: SELECT } as const;

const bodySchema = z.object({ name: z.string().trim().min(1).max(MAX_NAME) }).strict();
const idParams = z.object({ id: z.uuid() });

/** H-60: with a billing provider, the subscription follows the Clínica team. */
export function registerProfessionalRoutes(
  app: FastifyInstance,
  billing?: BillingProvider | undefined,
): void {
  const manage = { preHandler: requireTenant(Permission.assistantManage) };
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, (request) =>
    tenantOf(request)
      .withTenant((tx) => tx.professional.findMany(FIRST))
      .then((professionals) => ({ professionals })),
  );
  app.post(PATH, manage, (request, reply) =>
    billed(request, reply, () => addProfessional(request, reply, billing)),
  );
  app.put(ITEM_PATH, manage, renameProfessional);
  app.delete(ITEM_PATH, manage, (request, reply) =>
    billed(request, reply, () => removeProfessional(request, reply, billing)),
  );
}

/** The provider refused the new subscription value: the team change rolled back (502). */
async function billed(request: FastifyRequest, reply: FastifyReply, work: () => Promise<unknown>) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof TeamPriceFailure) return providerFailed(request, reply, error.reason);
    throw error;
  }
}

async function addProfessional(
  request: FastifyRequest,
  reply: FastifyReply,
  billing: BillingProvider | undefined,
) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const created = await tenant.withTenant(async (tx) => {
    const { plan } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { plan: true },
    });
    const before = await tx.professional.count();
    if (!canAddProfessional(PlanId[plan], before)) return null;
    const row = await tx.professional.create({
      data: { name: body.name, tenantId: tenant.tenantId },
      select: SELECT,
    });
    await repriceTeam(tx, { provider: billing, tenantId: tenant.tenantId, before });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: row.id,
      action: AuditAction.create,
      after: body,
    });
    return row;
  });
  if (!created) return reply.code(HttpStatus.conflict).send({ error: ErrorCode.planLimit });
  return reply.code(HttpStatus.created).send(created);
}

async function renameProfessional(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  const params = idParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    const before = await tx.professional.findUnique({
      where: { id: params.data.id },
      select: SELECT,
    });
    if (!before) return notFound(reply);
    const after = await tx.professional.update({
      where: { id: before.id },
      data: body,
      select: SELECT,
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: before.id,
      action: AuditAction.update,
      before,
      after: body,
    });
    return after;
  });
}

async function removeProfessional(
  request: FastifyRequest,
  reply: FastifyReply,
  billing: BillingProvider | undefined,
) {
  const params = idParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const first = await tx.professional.findFirst(FIRST);
    const before = await tx.professional.findUnique({
      where: { id: params.data.id },
      select: SELECT,
    });
    if (!before) return notFound(reply);
    const used =
      before.id === first?.id ||
      (await tx.appointment.count({ where: { professionalId: before.id } })) > 0;
    if (used) return reply.code(HttpStatus.conflict).send({ error: ErrorCode.inUse });
    // Their hours, blocks and services go with them; the service links cascade.
    await tx.availabilityRule.deleteMany({ where: { professionalId: before.id } });
    await tx.timeOff.deleteMany({ where: { professionalId: before.id } });
    const count = await tx.professional.count();
    await tx.professional.delete({ where: { id: before.id } });
    await repriceTeam(tx, { provider: billing, tenantId: tenant.tenantId, before: count });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: before.id,
      action: AuditAction.archive,
      before,
    });
    return { ok: true };
  });
}
