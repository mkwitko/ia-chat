import { Feature, manualPixProvider, normalizePixKey, PrepaymentMode } from '@app/core';
import { readFeatures, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { depositSettingsBody, type DepositSettingsBody } from './deposit-settings-schema.ts';

// H-52, H-85: how the professional charges ahead (none, deposit or full; fixed or percent; required
// or optional; methods) and where the money goes (their Pix key). Owner only, like billing (H-10).
// GET -> { settings | null, services: [{ id, name, priceCents, depositCents, depositPercent }],
//          feature, availableMethods }
// PUT depositSettingsBody (deposit-settings-schema.ts) -> the same view

export const DEPOSIT_SETTINGS_PATH = '/api/deposits/settings';
const ENTITY = 'deposit_settings';
const INVALID_KEY = 'invalid_pix_key';
const METHOD_UNAVAILABLE = 'method_unavailable';
const NO_KEY = '';

/** What the connected provider accepts. Only the manual Pix key today: card stays "em breve". */
const AVAILABLE_METHODS = manualPixProvider({
  key: NO_KEY,
  receiverName: NO_KEY,
  city: NO_KEY,
}).methods;

const SETTINGS_FIELDS = {
  mode: true,
  amountKind: true,
  fixedCents: true,
  percent: true,
  required: true,
  methods: true,
  pixKey: true,
  receiverName: true,
  city: true,
  holdMinutes: true,
  refundPolicy: true,
} as const;

export function registerDepositSettingsRoutes(app: FastifyInstance): void {
  app.get(DEPOSIT_SETTINGS_PATH, { preHandler: requireTenant(Permission.billingRead) }, read);
  app.put(DEPOSIT_SETTINGS_PATH, { preHandler: requireTenant(Permission.billingManage) }, save);
}

async function viewOf(tx: Tx, tenantId: string) {
  const settings = await tx.depositSettings.findUnique({
    where: { tenantId },
    select: SETTINGS_FIELDS,
  });
  const services = await tx.service.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, priceCents: true, depositCents: true, depositPercent: true },
  });
  const features = await readFeatures(tx, tenantId);
  const feature = features.find((state) => state.feature === Feature.pixDeposit);
  return { settings, services, feature, availableMethods: AVAILABLE_METHODS };
}

async function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant((tx) => viewOf(tx, tenant.tenantId));
}

/** The key to store: normalized, blank allowed only with prepayment off; null = invalid. */
function keyOf(body: DepositSettingsBody): string | null {
  if (!body.pixKey && body.mode === PrepaymentMode.none) return NO_KEY;
  return normalizePixKey(body.pixKey);
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, depositSettingsBody);
  if (!input) return reply;
  const { tenant, body } = input;
  const pixKey = keyOf(body);
  if (pixKey === null) return reply.code(HttpStatus.unprocessable).send({ error: INVALID_KEY });
  if (body.methods.some((method) => !AVAILABLE_METHODS.includes(method)))
    return reply.code(HttpStatus.unprocessable).send({ error: METHOD_UNAVAILABLE });
  const { tenantId } = tenant;
  const { services, ...rest } = body;
  const data = { ...rest, pixKey, refundPolicy: body.refundPolicy ?? null };
  return tenant.withTenant(async (tx) => {
    const before = await tx.depositSettings.findUnique({ where: { tenantId } });
    await tx.depositSettings.upsert({
      where: { tenantId },
      create: { tenantId, ...data },
      update: data,
    });
    for (const { id, depositCents, depositPercent } of services)
      await tx.service.updateMany({ where: { id }, data: { depositCents, depositPercent } });
    // The key is the professional's own payment data: kept out of the audit trail.
    const { pixKey: _key, receiverName: _name, city: _city, ...rule } = data;
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenantId,
      action: before ? AuditAction.update : AuditAction.create,
      after: { ...rule, services },
    });
    return viewOf(tx, tenantId);
  });
}
