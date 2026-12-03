import { randomUUID } from 'node:crypto';
import { FeatureKey, ReadingKind, type Tx } from './index.ts';

/** Fixture rows of the Recursos tables (H-51): one owner choice. */
async function seedFeatures(tx: Tx, tenantId: string): Promise<void> {
  await tx.featureSetting.create({
    data: { tenantId, feature: FeatureKey.audio_transcription, enabled: true },
  });
}

/** Fixture of the deposit settings (H-52): a fictitious random key. */
async function seedDeposit(tx: Tx, tenantId: string): Promise<void> {
  await tx.depositSettings.create({
    data: {
      tenantId,
      pixKey: '123e4567-e12b-12d1-a456-426655440000',
      receiverName: 'Consultorio Ficticio',
      city: 'Sao Paulo',
    },
  });
}

/** Fixture of an image reading (H-53): a fictitious receipt on the first message. */
async function seedReading(tx: Tx, ids: { tenantId: string; contactId: string }): Promise<void> {
  const message = await tx.message.findFirstOrThrow({
    where: { conversation: { contactId: ids.contactId } },
  });
  await tx.imageReading.create({
    data: {
      tenantId: ids.tenantId,
      contactId: ids.contactId,
      messageId: message.id,
      kind: ReadingKind.pix_receipt,
      data: { amountCents: 5_000, date: null, payee: null, pixKey: null },
    },
  });
}

/** Fixture of the reactivation ledger (H-57). */
async function seedReactivation(
  tx: Tx,
  ids: { tenantId: string; contactId: string },
): Promise<void> {
  await tx.reactivationSend.create({
    data: {
      tenantId: ids.tenantId,
      contactId: ids.contactId,
      providerMessageId: 'wamid.fixture-reactivation',
    },
  });
}

/** Fixture of the roteiro (H-77): one fictitious step. */
async function seedPlaybook(tx: Tx, tenantId: string): Promise<void> {
  await tx.assistantPlaybook.create({
    data: { tenantId, steps: [{ text: 'Cumprimente pelo nome.', enabled: true }] },
  });
}

/** Fixture of the anamnesis (H-81): the questionnaire and one unanswered link (no health data). */
async function seedAnamnesis(tx: Tx, ids: { tenantId: string; contactId: string }): Promise<void> {
  const questions = [
    { text: 'O que trouxe você até aqui?', kind: 'text', options: [], enabled: true },
  ];
  await tx.anamnesisSettings.create({ data: { tenantId: ids.tenantId, questions } });
  await tx.anamnesisForm.create({
    data: {
      tenantId: ids.tenantId,
      contactId: ids.contactId,
      secretHash: randomUUID(),
      questions,
      expiresAt: new Date(),
    },
  });
}

/** Fixture of a referral credit (H-74): a fictitious referred business and invoice. */
async function seedReferralCredit(tx: Tx, tenantId: string): Promise<void> {
  await tx.referralCredit.create({
    data: {
      tenantId,
      referredTenantId: randomUUID(),
      percent: 30,
      paymentId: `pay_fixture_${randomUUID()}`,
      dueDate: new Date('2027-03-05T00:00:00Z'),
      fullCents: 29_700,
      discountCents: 8_910,
    },
  });
}

/** Rows of the Recursos, deposit, image reading, reactivation, referral, roteiro and anamnesis tables for the isolation test. */
export async function seedExtras(tx: Tx, ids: { tenantId: string; contactId: string }) {
  await seedFeatures(tx, ids.tenantId);
  await seedDeposit(tx, ids.tenantId);
  await seedReading(tx, ids);
  await seedReactivation(tx, ids);
  await seedPlaybook(tx, ids.tenantId);
  await seedAnamnesis(tx, ids);
  await seedReferralCredit(tx, ids.tenantId);
}
