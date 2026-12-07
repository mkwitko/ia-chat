import { DiscountKind, discountValueError } from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { HttpStatus } from '../http.ts';
import { audit, AuditAction } from './audit.ts';
import { notFound, parsed, tenantOf } from './guarded.ts';

// H-112, spec 10 "Descontos": the discounts the assistant may offer, one rule per row. The on/off
// is the feature `service_discounts` (Recursos). Value: whole percent (1 to 99) or integer cents.

const PATH = '/api/discounts';
const ITEM_PATH = '/api/discounts/:id';
const ENTITY = 'service_discount';
const MAX_CONDITION = 120;
const SELECT = {
  id: true,
  serviceId: true,
  kind: true,
  value: true,
  condition: true,
  active: true,
} as const;

const bodySchema = z
  .object({
    /** Null = every service. */
    serviceId: z.uuid().nullable(),
    kind: z.enum(DiscountKind),
    value: z.int(),
    condition: z
      .string()
      .trim()
      .max(MAX_CONDITION)
      .transform((text) => text || null)
      .nullable(),
    active: z.boolean(),
  })
  .strict()
  .refine((body) => discountValueError(body.kind, body.value) === null);
const paramsSchema = z.object({ id: z.uuid() });

export function registerDiscountRoutes(app: FastifyInstance): void {
  const read = { preHandler: requireTenant(Permission.assistantRead) };
  const manage = { preHandler: requireTenant(Permission.assistantManage) };
  app.get(PATH, read, listDiscounts);
  app.post(PATH, manage, createDiscount);
  app.put(ITEM_PATH, manage, updateDiscount);
  app.delete(ITEM_PATH, manage, removeDiscount);
}

function listDiscounts(request: FastifyRequest) {
  return tenantOf(request).withTenant(async (tx) => ({
    discounts: await tx.serviceDiscount.findMany({ orderBy: { createdAt: 'asc' }, select: SELECT }),
  }));
}

async function createDiscount(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const created = await tenant.withTenant(async (tx) => {
    if (body.serviceId && !(await serviceExists(tx, body.serviceId))) return null;
    const row = await tx.serviceDiscount.create({
      data: { ...body, tenantId: tenant.tenantId },
      select: SELECT,
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: row.id,
      action: AuditAction.create,
      after: row,
    });
    return row;
  });
  return created ? reply.code(HttpStatus.created).send(created) : notFound(reply);
}

async function updateDiscount(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  const params = paramsSchema.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const after = await tenant.withTenant(async (tx) => {
    // RLS: another tenant's rule is simply not found.
    const before = await tx.serviceDiscount.findFirst({
      where: { id: params.data.id },
      select: SELECT,
    });
    if (!before || (body.serviceId && !(await serviceExists(tx, body.serviceId)))) return null;
    const row = await tx.serviceDiscount.update({
      where: { id: before.id },
      data: body,
      select: SELECT,
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: before.id,
      action: AuditAction.update,
      before,
      after: row,
    });
    return row;
  });
  return after ?? notFound(reply);
}

async function removeDiscount(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const removed = await tenant.withTenant(async (tx) => {
    const before = await tx.serviceDiscount.findFirst({
      where: { id: params.data.id },
      select: SELECT,
    });
    if (!before) return false;
    await tx.serviceDiscount.delete({ where: { id: before.id } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: before.id,
      action: AuditAction.remove,
      before,
    });
    return true;
  });
  return removed ? { ok: true } : notFound(reply);
}

async function serviceExists(tx: Tx, id: string) {
  return (await tx.service.count({ where: { id, active: true } })) > 0;
}
