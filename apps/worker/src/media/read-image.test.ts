import { randomUUID } from 'node:crypto';
import { ReadingKind, type RawReading } from '@app/core';
import {
  AppointmentCreator,
  FeatureKey,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  Plan,
  bookAppointment,
  createDb,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readPatientImage, type ReadImage } from './read-image.ts';

// H-53 with the database and a fake reader (nothing paid): the receipt becomes a suggestion
// on the matching deposit; it never confirms anything. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);
const IMAGE = { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' };
const blank = {
  amountCents: null,
  date: null,
  payee: null,
  pixKey: null,
  fullName: null,
  cpf: null,
  birthDate: null,
  summary: null,
};
const receipt: RawReading = { ...blank, kind: ReadingKind.pixReceipt, amountCents: 5_000 };

let scope = { tenantId: '', messageId: '', conversationId: '', paymentId: '' };

async function setup(plan: Plan) {
  const tenant = await db.client.tenant.create({
    data: { name: 'Leitura (fictício)', slug: `ocr-${randomUUID()}`, plan },
  });
  const tenantId = tenant.id;
  const ids = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    await tx.depositSettings.create({
      data: { tenantId, pixKey: 'pix@exemplo.com', receiverName: 'Clinica', city: 'Sao Paulo' },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    const message = await tx.message.create({
      data: {
        tenantId,
        conversationId: conversation.id,
        channelId: channel.id,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        type: MessageType.image,
        status: MessageStatus.received,
      },
    });
    return {
      serviceId: service.id,
      contactId: contact.id,
      conversationId: conversation.id,
      messageId: message.id,
    };
  });
  const booked = await bookAppointment(db, {
    tenantId,
    contactId: ids.contactId,
    serviceId: ids.serviceId,
    startsAt: MONDAY_9,
    key: randomUUID(),
    createdBy: AppointmentCreator.ai,
    now: NOW,
    deposit: { amountCents: 5_000, expiresAt: new Date(NOW.getTime() + 3_600_000) },
  });
  if (!booked.ok) throw new Error(booked.error);
  const payment = await db.withTenant(tenantId, (tx) => tx.payment.findFirstOrThrow());
  scope = {
    tenantId,
    messageId: ids.messageId,
    conversationId: ids.conversationId,
    paymentId: payment.id,
  };
}

const run = (readImage: ReadImage, onReceipt = vi.fn(() => Promise.resolve())) =>
  readPatientImage({ db, readImage, onReceipt, log: vi.fn() }, { ...scope, ...IMAGE });

const readings = () => db.withTenant(scope.tenantId, (tx) => tx.imageReading.findMany());

describe('reading a patient image (H-53)', () => {
  beforeEach(() => setup(Plan.agenda));

  it('stores a receipt as a suggestion on the matching deposit and tells the professional', async () => {
    const onReceipt = vi.fn(() => Promise.resolve());
    expect(await run(() => Promise.resolve(receipt), onReceipt)).toBe(ReadingKind.pixReceipt);
    const [row] = await readings();
    expect(row).toMatchObject({ paymentId: scope.paymentId, state: 'suggested' });
    expect(onReceipt).toHaveBeenCalledWith(scope.tenantId);
    const payment = await db.withTenant(scope.tenantId, (tx) => tx.payment.findFirstOrThrow());
    expect(payment.status).toBe('pending');
  });

  it('keeps a receipt of another amount without a match and without a notice', async () => {
    const onReceipt = vi.fn(() => Promise.resolve());
    await run(() => Promise.resolve({ ...receipt, amountCents: 4_000 }), onReceipt);
    expect((await readings())[0]?.paymentId).toBeNull();
    expect(onReceipt).not.toHaveBeenCalled();
  });

  it('stores nothing for "other" and survives a reader failure', async () => {
    expect(await run(() => Promise.resolve({ ...blank, kind: ReadingKind.other }))).toBeUndefined();
    expect(await run(() => Promise.reject(new Error('down')))).toBeUndefined();
    expect(await readings()).toEqual([]);
  });

  it('never calls the reader when the owner turned the feature off', async () => {
    await db.withTenant(scope.tenantId, (tx) =>
      tx.featureSetting.create({
        data: { tenantId: scope.tenantId, feature: FeatureKey.ocr_pix_receipt, enabled: false },
      }),
    );
    const reader = vi.fn(() => Promise.resolve(receipt));
    expect(await run(reader)).toBeUndefined();
    expect(reader).not.toHaveBeenCalled();
  });
});

describe('outside the plan', () => {
  it('never calls the reader on Essencial', async () => {
    await setup(Plan.essencial);
    const reader = vi.fn(() => Promise.resolve(receipt));
    expect(await run(reader)).toBeUndefined();
    expect(reader).not.toHaveBeenCalled();
  });
});

describe('documents (Pro)', () => {
  const document: RawReading = {
    ...blank,
    kind: ReadingKind.idDocument,
    fullName: 'Maria Ficticia',
    cpf: '529.982.247-25',
  };

  it('stores a document reading on Pro and asks for both kinds', async () => {
    await setup(Plan.pro);
    const reader = vi.fn<ReadImage>(() => Promise.resolve(document));
    expect(await run(reader)).toBe(ReadingKind.idDocument);
    expect(reader.mock.calls[0]?.[0].kinds).toEqual([
      ReadingKind.pixReceipt,
      ReadingKind.idDocument,
    ]);
    expect((await readings())[0]).toMatchObject({ kind: 'id_document', paymentId: null });
  });

  it('drops a document on Agenda, where only receipts are read', async () => {
    await setup(Plan.agenda);
    expect(await run(() => Promise.resolve(document))).toBeUndefined();
    expect(await readings()).toEqual([]);
  });
});

describe('exams (Pro, off by default)', () => {
  const exam: RawReading = {
    ...blank,
    kind: ReadingKind.medicalRequest,
    summary: 'Pedido de raio X.',
  };

  it('is not asked for until the owner turns it on, then stored for the professional', async () => {
    await setup(Plan.pro);
    const reader = vi.fn<ReadImage>(() => Promise.resolve(exam));
    expect(await run(reader)).toBeUndefined();
    expect(reader.mock.calls[0]?.[0].kinds).not.toContain(ReadingKind.medicalRequest);
    await db.withTenant(scope.tenantId, (tx) =>
      tx.featureSetting.create({
        data: { tenantId: scope.tenantId, feature: FeatureKey.ocr_medical_request, enabled: true },
      }),
    );
    expect(await run(reader)).toBe(ReadingKind.medicalRequest);
    expect((await readings())[0]).toMatchObject({ kind: 'medical_request' });
  });
});
