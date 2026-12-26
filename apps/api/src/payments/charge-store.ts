import { ChargeState } from '@app/core';
import { recordCharge, type Tx } from '@app/db';
import * as z from 'zod';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { AuditAction, audit } from '../setup/audit.ts';

// H-210: what a patient's charge is made of and how it is kept here (charge-routes.ts asks Asaas).

const DOUBLE_CLICK_MS = 120_000;
const MAX_CENTS = 100_000_00;
const MAX_DESCRIPTION = 200;
const MAX_DOCUMENT_INPUT = 32;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const ENTITY = 'patient_charge';

export const chargeBody = z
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
type ChargeBody = z.infer<typeof chargeBody>;

/** The same charge again within two minutes is a double click: the first one is the answer. */
export const justCreated = (tx: Tx, body: ChargeBody) =>
  tx.patientCharge.findFirst({
    where: {
      contactId: body.contactId,
      appointmentId: body.appointmentId ?? null,
      amountCents: body.amountCents,
      description: body.description,
      dueDate: new Date(body.dueDate),
      status: ChargeState.pending,
      createdAt: { gt: new Date(Date.now() - DOUBLE_CLICK_MS) },
    },
  });

export async function saveCharge(
  tx: Tx,
  args: {
    tenant: TenantContext;
    body: ChargeBody;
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
  const saved = await recordCharge(tx, {
    tenantId,
    contactId: body.contactId,
    appointmentId: body.appointmentId ?? null,
    asaasPaymentId: created.id,
    amountCents: body.amountCents,
    description: body.description,
    dueDate: body.dueDate,
    invoiceUrl: created.invoiceUrl,
    createdBy: tenant.userId,
  });
  await audit(tx, tenant, { entity: ENTITY, entityId: saved.id, action: AuditAction.create });
  return saved;
}
