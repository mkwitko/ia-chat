import { randomUUID } from 'node:crypto';
import { PaymentAccountStatus, PatientChargeStatus, type Tx } from './index.ts';

const FIXTURE = {
  account: {
    asaasAccountId: 'acc_fixture',
    walletId: 'wallet_fixture',
    // Ciphertext placeholder: never a real key.
    apiKeyEnc: 'v1.fixture.fixture.fixture',
    webhookTokenHash: 'fixture-hash',
  },
  customer: 'cus_fixture',
  charge: {
    amountCents: 18_000,
    description: 'Consulta (fictícia)',
    dueDate: new Date('2027-01-05'),
    invoiceUrl: 'https://asaas.example.test/i/fixture',
  },
} as const;

/** H-210: one sub-account, one Asaas customer, one charge and one applied event. */
export async function seedPayments(
  tx: Tx,
  ids: { tenantId: string; contactId: string },
): Promise<void> {
  const { tenantId, contactId } = ids;
  await tx.paymentAccount.create({
    data: { tenantId, status: PaymentAccountStatus.approved, ...FIXTURE.account },
  });
  await tx.paymentCustomer.create({
    data: { tenantId, contactId, asaasCustomerId: FIXTURE.customer },
  });
  await tx.patientCharge.create({
    data: {
      tenantId,
      contactId,
      asaasPaymentId: `pay_${randomUUID()}`,
      status: PatientChargeStatus.pending,
      ...FIXTURE.charge,
    },
  });
  await tx.paymentEvent.create({ data: { id: `evt_${randomUUID()}`, tenantId } });
}
