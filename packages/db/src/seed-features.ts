import { randomUUID } from 'node:crypto';
import {
  ChatRescheduleOutcome,
  ContactFactKind,
  DayPeriod,
  DiagnosisKind,
  DiagnosisSeverity,
  FactSource,
  FailureKind,
  DiscountKind,
  emitJourneyEvent,
  FeatureKey,
  JourneyEventKind,
  JourneySource,
  KnowledgeDocumentKind,
  ReadingKind,
  ToolOutcome,
  type Tx,
} from './index.ts';
import { seedPayments } from './seed-payments.ts';

/** Fixture rows of the Recursos tables (H-51): one owner choice. */
async function seedFeatures(tx: Tx, tenantId: string): Promise<void> {
  await tx.featureSetting.create({
    data: { tenantId, feature: FeatureKey.audio_transcription, enabled: true },
  });
}

/** H-175: one active finding and one tool call outcome (codes only). */
async function seedDiagnosis(tx: Tx, tenantId: string): Promise<void> {
  const now = new Date();
  await tx.diagnosis.create({
    data: {
      tenantId,
      kind: DiagnosisKind.tool_errors,
      subject: 'fixture_tool',
      severity: DiagnosisSeverity.warning,
      firstSeenAt: now,
      lastSeenAt: now,
    },
  });
  await tx.toolCall.create({ data: { tenantId, tool: 'fixture_tool', outcome: ToolOutcome.ok } });
}

/** Fixture of an image reading (H-53): a fictitious document on the first message. */
async function seedReading(tx: Tx, ids: { tenantId: string; contactId: string }): Promise<void> {
  const message = await tx.message.findFirstOrThrow({
    where: { conversation: { contactId: ids.contactId } },
  });
  await tx.imageReading.create({
    data: {
      tenantId: ids.tenantId,
      contactId: ids.contactId,
      messageId: message.id,
      kind: ReadingKind.id_document,
      data: { fullName: 'Paciente Ficticio', cpf: null, birthDate: null },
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
  // H-83: one personal booking link (a hash, no patient data).
  await tx.bookingLink.create({
    data: {
      id: randomUUID(),
      tenantId: ids.tenantId,
      contactId: ids.contactId,
      secretHash: randomUUID(),
      expiresAt: new Date(),
    },
  });
  // H-112: one discount for every service.
  await tx.serviceDiscount.create({
    data: { tenantId: ids.tenantId, kind: DiscountKind.percent, value: 10, condition: 'à vista' },
  });
}

/** Fixture of the owner's material (H-78): one fictitious pasted text, one chunk. */
async function seedMaterial(tx: Tx, tenantId: string): Promise<void> {
  const text = 'Estacionamento conveniado na rua de trás.';
  const document = await tx.knowledgeDocument.create({
    data: {
      tenantId,
      name: 'Perguntas do consultório',
      kind: KnowledgeDocumentKind.text,
      sizeBytes: text.length,
      chars: text.length,
    },
  });
  await tx.knowledgeChunk.create({
    data: { tenantId, documentId: document.id, position: 0, text },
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

/** Fixture of a "Resposta errada" and a weekly review (H-79) on the first message. */
async function seedAnswerQuality(tx: Tx, ids: { tenantId: string; contactId: string }) {
  const message = await tx.message.findFirstOrThrow({
    where: { conversation: { contactId: ids.contactId } },
  });
  const { tenantId } = ids;
  const conversationId = message.conversationId;
  await tx.answerRating.create({
    data: { tenantId, conversationId, messageId: message.id, reason: FailureKind.too_long },
  });
  await tx.qualityReview.create({
    data: {
      tenantId,
      conversationId,
      reviewDay: new Date('2027-01-04T00:00:00Z'),
      passed: false,
      failures: [FailureKind.too_long],
      neurons: 90,
    },
  });
  await tx.conversationScore.create({
    data: { tenantId, conversationId, day: new Date('2027-01-04T00:00:00Z'), score: 10 },
  });
}

/** Rows of the Recursos, image reading, reactivation, referral, roteiro, material, quality, anamnesis and booking link tables for the isolation test. */
export async function seedExtras(tx: Tx, ids: { tenantId: string; contactId: string }) {
  await seedFeatures(tx, ids.tenantId);
  await seedPayments(tx, ids);
  await seedReading(tx, ids);
  await seedReactivation(tx, ids);
  await seedPlaybook(tx, ids.tenantId);
  await seedDiagnosis(tx, ids.tenantId);
  await seedAnamnesis(tx, ids);
  await seedMaterial(tx, ids.tenantId);
  await seedReferralCredit(tx, ids.tenantId);
  await seedAnswerQuality(tx, ids);
  const journey = { kind: JourneyEventKind.patient_message, source: JourneySource.patient };
  await emitJourneyEvent(tx, { ...ids, ...journey, now: new Date() });
  // JOR-03 (H-127): one preference the professional set (no expiry).
  await tx.contactFact.create({
    data: {
      tenantId: ids.tenantId,
      contactId: ids.contactId,
      kind: ContactFactKind.preferred_period,
      source: FactSource.professional,
      period: DayPeriod.morning,
    },
  });
  // JOR-07 (H-134): one answer (a score only) to the question after a visit.
  const visit = await tx.appointment.findFirstOrThrow({ where: { contactId: ids.contactId } });
  await tx.satisfactionResponse.create({
    data: { tenantId: ids.tenantId, contactId: ids.contactId, appointmentId: visit.id, score: 3 },
  });
  await seedChatReschedule(tx, { ...ids, visit });
}

/** H-227: one move the professional's chat made. */
async function seedChatReschedule(
  tx: Tx,
  { tenantId, contactId, visit }: { tenantId: string; contactId: string; visit: Visit },
) {
  const conversation = await tx.conversation.findFirstOrThrow({ where: { contactId } });
  await tx.chatReschedule.create({
    data: {
      tenantId,
      contactId,
      conversationId: conversation.id,
      fromAppointmentId: visit.id,
      fromStartsAt: visit.startsAt,
      toStartsAt: visit.startsAt,
      outcome: ChatRescheduleOutcome.failed,
    },
  });
}

interface Visit {
  id: string;
  startsAt: Date;
}
