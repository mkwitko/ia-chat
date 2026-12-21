import {
  accountStateOf,
  chargeStateOf,
  ChargeState,
  isPaymentEvent,
  patientEventSchema,
  type PatientEvent,
} from '@app/core';
import { Prisma, type Tx } from '@app/db';
import { AlertEvent } from '@app/observability';
import type { FastifyInstance } from 'fastify';
import * as z from 'zod';
import { HttpStatus } from '../http.ts';
import { PATIENT_WEBHOOK_PATH } from './account-routes.ts';
import { tokenMatchesHash, type PaymentsSetup } from './setup.ts';

const TOKEN_HEADER = 'asaas-access-token';
const CODE_UNREADABLE = 'unreadable_patient_payment_event';
const CODE_APPLY_FAILED = 'patient_payment_event_failed';
const UNIQUE_VIOLATION = 'P2002';
const params = z.object({ tenantId: z.uuid() });

/**
 * H-210: webhook of one consultório's sub-account. The `asaas-access-token` header is that
 * consultório's own token (only its hash is stored). Idempotent by event id. Only the Asaas
 * event marks a charge paid.
 */
export function registerPatientPaymentsWebhook(
  app: FastifyInstance,
  setup: PaymentsSetup | null,
): void {
  if (!setup) return;
  app.post(`${PATIENT_WEBHOOK_PATH}/:tenantId`, async (request, reply) => {
    const route = params.safeParse(request.params);
    if (!route.success) return reply.code(HttpStatus.unauthorized).send();
    const { tenantId } = route.data;
    const account = await app.db.withTenant(tenantId, (tx) => tx.paymentAccount.findFirst());
    if (!account || !tokenMatchesHash(request.headers[TOKEN_HEADER], account.webhookTokenHash))
      return reply.code(HttpStatus.unauthorized).send();
    const event = patientEventSchema.safeParse(request.body);
    if (!event.success) {
      // Acknowledged: Asaas would retry an unreadable body until it pauses the whole queue.
      app.alert(AlertEvent.webhookError, { requestId: request.id, code: CODE_UNREADABLE });
      return reply.code(HttpStatus.ok).send();
    }
    try {
      const paid = await app.db.withTenant(tenantId, (tx) => apply(tx, tenantId, event.data));
      if (paid) await setup.notifyPaid?.(tenantId);
    } catch (error) {
      app.alert(AlertEvent.webhookError, { requestId: request.id, code: CODE_APPLY_FAILED }, error);
      return reply.code(HttpStatus.internalError).send();
    }
    return reply.code(HttpStatus.ok).send();
  });
}

/** True when this event turned a charge into paid for the first time. */
async function apply(tx: Tx, tenantId: string, event: PatientEvent): Promise<boolean> {
  try {
    await tx.paymentEvent.create({ data: { id: event.id, tenantId } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION)
      return false;
    throw error;
  }
  const account = accountStateOf(event.event);
  if (account) await tx.paymentAccount.updateMany({ data: { status: account } });
  const state = isPaymentEvent(event.event) ? chargeStateOf(event.event) : null;
  if (!state || !event.payment) return false;
  const result = await tx.patientCharge.updateMany({
    where: {
      asaasPaymentId: event.payment.id,
      // A paid charge never goes back; a cancelled one stays cancelled.
      status: { notIn: [ChargeState.paid, ChargeState.cancelled] },
    },
    data: { status: state, ...(state === ChargeState.paid ? { paidAt: new Date() } : {}) },
  });
  return state === ChargeState.paid && result.count > 0;
}
