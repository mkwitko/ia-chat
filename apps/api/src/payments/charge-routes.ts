import {
  decryptToken,
  isValidDocument,
  normalizeDocument,
  ChargeState,
  PaymentAccountState,
} from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { AuditAction, audit } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { paymentsOff, type PaymentsSetup } from './setup.ts';

export const CHARGES_PATH = '/api/payments/charges';
const CHARGE_PATH = '/api/payments/charges/:id';
const ENTITY = 'patient_charge';
const LIST_LIMIT = 100;
const DATE_LENGTH = 'yyyy-mm-dd'.length;
const MAX_CENTS = 100_000_00;
const MAX_DESCRIPTION = 200;
const MAX_DOCUMENT_INPUT = 32;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const chargeBody = z
  .object({
    contactId: z.uuid(),
    appointmentId: z.uuid().optional(),
    amountCents: z.number().int().positive().max(MAX_CENTS),
    description: z.string().trim().min(1).max(MAX_DESCRIPTION),
    dueDate: z.string().regex(DATE),
    /** Sent to Asaas only; never stored here. */
    patientDocument: z.string().max(MAX_DOCUMENT_INPUT),
  })
  .strict();
const listQuery = z.object({ contactId: z.uuid().optional() });
const idParams = z.object({ id: z.uuid() });

const toView = (row: {
  id: string;
  contactId: string;
  appointmentId: string | null;
  amountCents: number;
  description: string;
  dueDate: Date;
  status: string;
  invoiceUrl: string;
  paidAt: Date | null;
  createdAt: Date;
}) => ({ ...row, dueDate: row.dueDate.toISOString().slice(0, DATE_LENGTH) });

/** Spec 10 (H-210): charge a patient from the panel; the Asaas link goes back to be copied. */
export function registerChargeRoutes(app: FastifyInstance, setup: PaymentsSetup | null): void {
  const read = { preHandler: requireTenant(Permission.customersRead) };
  const write = { preHandler: requireTenant(Permission.customersUpdate) };
  app.get(CHARGES_PATH, read, listCharges);
  app.post(CHARGES_PATH, write, (request, reply) =>
    setup ? createCharge(request, reply, setup) : paymentsOff(reply),
  );
  app.delete(CHARGE_PATH, write, (request, reply) =>
    setup ? cancelCharge(request, reply, setup) : paymentsOff(reply),
  );
}

async function listCharges(request: FastifyRequest) {
  const tenant = tenantOf(request);
  const query = listQuery.parse(request.query);
  const rows = await tenant.withTenant((tx) =>
    tx.patientCharge.findMany({
      where: query.contactId ? { contactId: query.contactId } : {},
      include: { contact: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    }),
  );
  return {
    charges: rows.map(({ contact, ...row }) => ({ ...toView(row), contactName: contact.name })),
  };
}

interface Refusal {
  refusal: number;
  error: string;
}

interface Ready {
  key: string;
  contact: { id: string; name: string | null; phoneE164: string | null };
  customerId: string | null;
}

/** The approved account's key, the contact and the Asaas customer (if any), or why not. */
async function loadReady(args: {
  tenant: TenantContext;
  contactId: string;
  setup: PaymentsSetup;
}): Promise<Ready | Refusal> {
  const { tenant, contactId, setup } = args;
  const loaded = await tenant.withTenant(async (tx) => ({
    account: await tx.paymentAccount.findFirst(),
    contact: await tx.contact.findFirst({ where: { id: contactId } }),
    customer: await tx.paymentCustomer.findFirst({ where: { contactId } }),
  }));
  const { account, contact, customer } = loaded;
  if (!contact) return { refusal: HttpStatus.notFound, error: ErrorCode.notFound };
  if (account?.status !== PaymentAccountState.approved)
    return { refusal: HttpStatus.conflict, error: ErrorCode.paymentsNotReady };
  const key = decryptToken(account.apiKeyEnc, setup.tokenKey);
  return { key, contact, customerId: customer?.asaasCustomerId ?? null };
}

async function createCharge(request: FastifyRequest, reply: FastifyReply, setup: PaymentsSetup) {
  const input = parsed(request, reply, chargeBody);
  if (!input) return reply;
  const { tenant, body } = input;
  if (!isValidDocument(body.patientDocument))
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const ready = await loadReady({ tenant, contactId: body.contactId, setup });
  if ('refusal' in ready) return reply.code(ready.refusal).send({ error: ready.error });
  const { key, contact } = ready;
  const customerId =
    ready.customerId ??
    (await setup.client.createCustomer(key, {
      name: contact.name ?? contact.phoneE164 ?? contact.id,
      cpfCnpj: normalizeDocument(body.patientDocument),
      reference: contact.id,
    }));
  const created = await setup.client.createCharge(key, {
    customerId,
    cents: body.amountCents,
    description: body.description,
    dueDate: body.dueDate,
    reference: contact.id,
  });
  const saved = await tenant.withTenant((tx) =>
    saveCharge(tx, { tenant, body, created, newCustomer: ready.customerId ? null : customerId }),
  );
  return reply.code(HttpStatus.created).send(toView(saved));
}

async function saveCharge(
  tx: Tx,
  args: {
    tenant: TenantContext;
    body: z.infer<typeof chargeBody>;
    created: { id: string; invoiceUrl: string };
    newCustomer: string | null;
  },
) {
  const { tenant, body, created, newCustomer } = args;
  const { tenantId } = tenant;
  if (newCustomer)
    await tx.paymentCustomer.create({
      data: { tenantId, contactId: body.contactId, asaasCustomerId: newCustomer },
    });
  const saved = await tx.patientCharge.create({
    data: {
      tenantId,
      contactId: body.contactId,
      appointmentId: body.appointmentId ?? null,
      asaasPaymentId: created.id,
      amountCents: body.amountCents,
      description: body.description,
      dueDate: new Date(body.dueDate),
      invoiceUrl: created.invoiceUrl,
      createdBy: tenant.userId,
    },
  });
  await audit(tx, tenant, { entity: ENTITY, entityId: saved.id, action: AuditAction.create });
  return saved;
}

async function cancelCharge(request: FastifyRequest, reply: FastifyReply, setup: PaymentsSetup) {
  const tenant = tenantOf(request);
  const params = idParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const loaded = await tenant.withTenant(async (tx) => ({
    charge: await tx.patientCharge.findFirst({ where: { id: params.data.id } }),
    account: await tx.paymentAccount.findFirst(),
  }));
  const { charge, account } = loaded;
  if (!charge || !account) return notFound(reply);
  if (charge.status === ChargeState.paid)
    return reply.code(HttpStatus.conflict).send({ error: ErrorCode.invalidRequest });
  await setup.client.cancelCharge(
    decryptToken(account.apiKeyEnc, setup.tokenKey),
    charge.asaasPaymentId,
  );
  await tenant.withTenant(async (tx) => {
    await tx.patientCharge.update({
      where: { id: charge.id },
      data: { status: ChargeState.cancelled },
    });
    await audit(tx, tenant, { entity: ENTITY, entityId: charge.id, action: AuditAction.update });
  });
  return reply.code(HttpStatus.ok).send({ status: ChargeState.cancelled });
}
