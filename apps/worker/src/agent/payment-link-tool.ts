import { PAYMENT_LINK_TOOL_TEXT } from '@app/ai';
import { ToolName } from '@app/agent';
import { ChargeState, type PatientPaymentsClient } from '@app/core';
import {
  approvedPaymentAccount,
  asaasCustomerOf,
  chargeableAppointment,
  livePendingCharge,
  turnStillCurrent,
  type Db,
} from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import {
  chargeForAppointment,
  dayIn,
  linkResult,
  notSent,
  SITUATION,
  type Chargeable,
} from './payment-charge.ts';
import type { ToolContext } from './tools.ts';
import { TURN_CHANGED, turnOf } from './turn-guard.ts';

// H-210 (E): the assistant sends the payment link of a charge. Offered only while the tenant's
// Asaas sub-account is approved. The price is the catalog's, never the model's; the state is ours.

export interface PaymentLinkConfig {
  client: Pick<PatientPaymentsClient, 'createCharge' | 'cancelCharge'>;
  /** PAYMENTS_TOKEN_KEY: decrypts the sub-account key, only when a charge is made. */
  tokenKey: string;
  apiKeyEnc: string;
}

/** What the worker has when ASAAS_API_KEY and PAYMENTS_TOKEN_KEY are set; absent, the tool is off. */
export interface PaymentsSetup {
  client: PaymentLinkConfig['client'];
  tokenKey: string;
}

/** The tool's config when the account is approved and the setup exists; otherwise nothing. */
export async function paymentLinkConfig(
  db: Db,
  { tenantId, setup }: { tenantId: string; setup: PaymentsSetup | undefined },
): Promise<PaymentLinkConfig | undefined> {
  if (!setup) return undefined;
  const account = await db.withTenant(tenantId, (tx) => approvedPaymentAccount(tx));
  return account ? { ...setup, apiKeyEnc: account.apiKeyEnc } : undefined;
}

export const paymentLinkTools = (context: ToolContext, config: PaymentLinkConfig | undefined) =>
  config ? { [ToolName.paymentLink]: paymentLinkTool(context, config) } : {};

const Found = { stale: 'stale', pending: 'pending', appointment: 'appointment' } as const;

type Lookup =
  | { kind: typeof Found.stale }
  | {
      kind: typeof Found.pending;
      charge: { invoiceUrl: string; amountCents: number; dueDate: Date };
    }
  | {
      kind: typeof Found.appointment;
      appointment: Chargeable | null;
      customerId: string | undefined;
    };

async function lookup(context: ToolContext, appointmentId: string | undefined): Promise<Lookup> {
  const { db, tenantId, contactId, now, timezone } = context;
  return db.withTenant(tenantId, async (tx): Promise<Lookup> => {
    if (!(await turnStillCurrent(tx, turnOf(context)))) return { kind: Found.stale };
    const charge = await livePendingCharge(tx, { contactId, today: dayIn(timezone, now) });
    if (charge) return { kind: Found.pending, charge };
    const appointment = await chargeableAppointment(tx, { contactId, now, appointmentId });
    const customer = await asaasCustomerOf(tx, contactId);
    return { kind: Found.appointment, appointment, customerId: customer?.asaasCustomerId };
  });
}

/** What the appointment's existing charges say; undefined when there is none to speak of. */
function standing(appointment: Chargeable): string | undefined {
  const states = appointment.patientCharges.map(({ status }) => status);
  if (states.includes(ChargeState.paid)) return SITUATION.paid;
  return states.some((state) => state !== ChargeState.cancelled) ? SITUATION.overdue : undefined;
}

export function paymentLinkTool(context: ToolContext, config: PaymentLinkConfig) {
  return tool({
    description: PAYMENT_LINK_TOOL_TEXT,
    // No amount, no date: the only thing the model may pick is which upcoming appointment.
    inputSchema: z.object({ agendamento: z.uuid().optional() }),
    execute: async ({ agendamento }) => {
      const found = await lookup(context, agendamento);
      if (found.kind === Found.stale) return TURN_CHANGED;
      if (found.kind === Found.pending) {
        const { invoiceUrl: url, amountCents: cents, dueDate } = found.charge;
        context.effects.paymentLink = url;
        return linkResult({ url, cents, dueDate });
      }
      const { appointment, customerId } = found;
      if (!appointment) return notSent();
      const said = standing(appointment);
      // Approve mode (H-84): nothing is created at Asaas before the professional approves.
      if (said || !customerId || context.proposeOnly) return notSent(said);
      return chargeForAppointment(context, config, { appointment, customerId });
    },
  });
}
