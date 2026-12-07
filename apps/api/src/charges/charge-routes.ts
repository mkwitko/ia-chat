import { Feature, parseBusinessProfile } from '@app/core';
import {
  cancelCharge,
  ChargeOutcome,
  createSessionCharge,
  featureEnabledIn,
  listPendingCharges,
  SessionChargeKind,
  settleCharge,
  unsettleCharge,
  type Tx,
} from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireFeature } from '../features/feature-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { chargeMessages } from './charge-message.ts';

// H-107 (spec 05, "Cobrança de sessão e pacote pela chave Pix"): the professional charges a
// session or a package with the Pix key of the deposit, and taps "Recebi" when the money arrives.
// POST /api/customers/:id/charges { kind: 'session', serviceId, appointmentId? }
//                               | { kind: 'package', name } -> { id, text, code } | 409
// GET  /api/charges -> pending charges
// POST /api/charges/:id/{confirm,undo,cancel} -> { status } | 404 | 409 charge_in_use

export const CHARGES_PATH = '/api/charges';
const OPTIONS_PATH = `${CHARGES_PATH}/options`;
const CUSTOMER_CHARGES_PATH = '/api/customers/:id/charges';
const ENTITY = 'session_charge';
const customerParams = z.object({ id: z.uuid() });
const chargeParams = z.object({ id: z.uuid() });
const createSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal(SessionChargeKind.session),
      serviceId: z.uuid(),
      appointmentId: z.uuid().optional(),
    })
    .strict(),
  z.object({ kind: z.literal(SessionChargeKind.package), name: z.string().trim().min(1) }).strict(),
]);
type CreateBody = z.infer<typeof createSchema>;

export function registerChargeRoutes(app: FastifyInstance): void {
  const feature = requireFeature(Feature.sessionPixCharge);
  const guard = { preHandler: [requireTenant(Permission.agendaBook), feature] };
  app.post(CUSTOMER_CHARGES_PATH, guard, create);
  const read = { preHandler: [requireTenant(Permission.agendaRead), feature] };
  app.get(CHARGES_PATH, read, list);
  app.get(OPTIONS_PATH, read, options);
  for (const [kind, path] of [
    [Change.paid, 'confirm'],
    [Change.undo, 'undo'],
    [Change.cancel, 'cancel'],
  ] as const)
    app.post(`${CHARGES_PATH}/:id/${path}`, guard, (request, reply) =>
      change(request, reply, kind),
    );
}

interface Item {
  description: string;
  amountCents: number;
  packageSessions?: number;
}

/** The price comes from the service or the profile package, never from the request. */
async function itemOf(tx: Tx, tenantId: string, body: CreateBody): Promise<Item | null> {
  if (body.kind === SessionChargeKind.session) {
    const service = await tx.service.findUnique({ where: { id: body.serviceId } });
    return service?.priceCents
      ? { description: service.name, amountCents: service.priceCents }
      : null;
  }
  if (!(await featureEnabledIn(tx, tenantId, Feature.packageBalance))) return null;
  const { businessProfile } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { businessProfile: true },
  });
  const found = parseBusinessProfile(businessProfile).packages.find(
    (item) => item.name === body.name && item.sessions !== undefined && item.priceCents > 0,
  );
  return found?.sessions
    ? { description: found.name, amountCents: found.priceCents, packageSessions: found.sessions }
    : null;
}

async function create(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, createSchema);
  const params = customerParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const made = await tenant.withTenant(async (tx) => {
    const contact = await tx.contact.findUnique({ where: { id: params.data.id } });
    if (!contact) return ErrorCode.notFound;
    const item = await itemOf(tx, tenant.tenantId, body);
    if (!item) return ErrorCode.chargeItemMissing;
    if (!(await tx.depositSettings.findUnique({ where: { tenantId: tenant.tenantId } })))
      return ErrorCode.pixKeyMissing;
    const charge = await createSessionCharge(tx, {
      tenantId: tenant.tenantId,
      contactId: contact.id,
      appointmentId: body.kind === SessionChargeKind.session ? body.appointmentId : undefined,
      ...item,
    });
    const messages = await chargeMessages(tx, charge);
    if (!messages) throw new Error(ErrorCode.pixKeyMissing);
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: charge.id,
      action: AuditAction.create,
      after: { contactId: contact.id, kind: charge.kind, amountCents: charge.amountCents },
    });
    return { id: charge.id, ...messages };
  });
  if (made === ErrorCode.notFound) return notFound(reply);
  if (!(made instanceof Object)) return reply.code(HttpStatus.conflict).send({ error: made });
  return made;
}

/** What can be charged: the services with a price and, with the package balance on, the packages. */
async function options(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const services = await tx.service.findMany({
      where: { active: true, priceCents: { gt: 0 } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, priceCents: true },
    });
    const withPackages = await featureEnabledIn(tx, tenant.tenantId, Feature.packageBalance);
    const { businessProfile } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { businessProfile: true },
    });
    const packages = withPackages
      ? parseBusinessProfile(businessProfile).packages.filter(
          (item) => item.sessions !== undefined && item.priceCents > 0,
        )
      : [];
    const key = await tx.depositSettings.findUnique({ where: { tenantId: tenant.tenantId } });
    return { services, packages, keySaved: key !== null };
  });
}

async function list(request: FastifyRequest) {
  return tenantOf(request).withTenant(listPendingCharges);
}

const Change = { paid: 'paid', undo: 'undo', cancel: 'cancel' } as const;
type Change = (typeof Change)[keyof typeof Change];

async function run(tx: Tx, change: Change, ids: { tenantId: string; chargeId: string }) {
  if (change === Change.paid) return settleCharge(tx, { ...ids, now: new Date() });
  return change === Change.undo ? unsettleCharge(tx, ids.chargeId) : cancelCharge(tx, ids.chargeId);
}

async function change(request: FastifyRequest, reply: FastifyReply, kind: Change) {
  const params = chargeParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const chargeId = params.data.id;
  const outcome = await tenant.withTenant(async (tx) => {
    const done = await run(tx, kind, { tenantId: tenant.tenantId, chargeId });
    if (done === ChargeOutcome.ok)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: chargeId,
        action: AuditAction.update,
        after: { change: kind },
      });
    return done;
  });
  if (outcome === ChargeOutcome.notFound) return notFound(reply);
  if (outcome !== ChargeOutcome.ok) return reply.code(HttpStatus.conflict).send({ error: outcome });
  return { status: kind };
}
