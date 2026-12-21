import {
  AppointmentStatus,
  PatientChargeStatus,
  PaymentAccountStatus,
} from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// H-210: reads and the one write both the panel (API) and the assistant (worker) use for
// patient charges. The model never supplies a price: it comes from the service catalog.

const LIVE_APPOINTMENT = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export interface NewChargeRecord {
  tenantId: string;
  contactId: string;
  appointmentId: string | null;
  asaasPaymentId: string;
  amountCents: number;
  description: string;
  /** yyyy-mm-dd. */
  dueDate: string;
  invoiceUrl: string;
  createdBy: string | null;
}

export function recordCharge(tx: Tx, data: NewChargeRecord) {
  return tx.patientCharge.create({ data: { ...data, dueDate: new Date(data.dueDate) } });
}

/** The tenant's payment account, only when Asaas approved it; otherwise the assistant has no tool. */
export function approvedPaymentAccount(tx: Tx) {
  return tx.paymentAccount.findFirst({
    where: { status: PaymentAccountStatus.approved },
    select: { apiKeyEnc: true },
  });
}

/** The contact's newest charge still waiting for payment and not past its due date. */
export function livePendingCharge(tx: Tx, args: { contactId: string; today: string }) {
  return tx.patientCharge.findFirst({
    where: {
      contactId: args.contactId,
      status: PatientChargeStatus.pending,
      dueDate: { gte: new Date(args.today) },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** The contact's upcoming appointment (the given one, or the next), with its charges and price. */
export function chargeableAppointment(
  tx: Tx,
  args: { contactId: string; now: Date; appointmentId?: string | undefined },
) {
  return tx.appointment.findFirst({
    where: {
      contactId: args.contactId,
      status: { in: LIVE_APPOINTMENT },
      startsAt: { gt: args.now },
      ...(args.appointmentId ? { id: args.appointmentId } : {}),
    },
    orderBy: { startsAt: 'asc' },
    select: {
      id: true,
      service: { select: { name: true, priceCents: true } },
      patientCharges: { select: { status: true } },
    },
  });
}

/** Asaas customer of the contact, when one was already made (no CPF needed). */
export function asaasCustomerOf(tx: Tx, contactId: string) {
  return tx.paymentCustomer.findFirst({
    where: { contactId },
    select: { asaasCustomerId: true },
  });
}
