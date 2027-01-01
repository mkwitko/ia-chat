import { randomUUID } from 'node:crypto';
import { ReadingKind, type RawReading } from '@app/core';
import {
  FeatureKey,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  Plan,
  createDb,
} from '@app/db';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { readPatientImage, type ReadImage } from './read-image.ts';

// H-53 with the database and a fake reader (nothing paid): a reading becomes a suggestion for
// the professional; it never acts on anything. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const IMAGE = { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' };
const blank = {
  fullName: null,
  cpf: null,
  birthDate: null,
  summary: null,
  amount: null,
  paidOn: null,
};
const document: RawReading = {
  ...blank,
  kind: ReadingKind.idDocument,
  fullName: 'Maria Ficticia',
  cpf: '529.982.247-25',
};

let scope = { tenantId: '', messageId: '', conversationId: '' };

async function setup(plan: Plan) {
  const tenant = await db.client.tenant.create({
    data: { name: 'Leitura (fictício)', slug: `ocr-${randomUUID()}`, plan },
  });
  const tenantId = tenant.id;
  scope = await db.withTenant(tenantId, async (tx) => {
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
    return { tenantId, messageId: message.id, conversationId: conversation.id };
  });
}

const run = (readImage: ReadImage) =>
  readPatientImage({ db, readImage, log: vi.fn() }, { ...scope, ...IMAGE });

const readings = () => db.withTenant(scope.tenantId, (tx) => tx.imageReading.findMany());

describe('documents (Pro)', () => {
  it('stores a document reading as a suggestion', async () => {
    await setup(Plan.pro);
    const reader = vi.fn<ReadImage>(() => Promise.resolve(document));
    expect(await run(reader)).toEqual({ kind: ReadingKind.idDocument });
    expect(reader.mock.calls[0]?.[0].kinds).toEqual([ReadingKind.idDocument]);
    expect((await readings())[0]).toMatchObject({ kind: 'id_document', state: 'suggested' });
  });

  it('tells only the kind of "other" and survives a reader failure', async () => {
    await setup(Plan.pro);
    expect(await run(() => Promise.resolve({ ...blank, kind: ReadingKind.other }))).toEqual({
      kind: ReadingKind.other,
    });
    expect(await run(() => Promise.reject(new Error('down')))).toBeUndefined();
    expect(await readings()).toEqual([]);
  });

  it('asks for no fields and stores nothing when the owner turned the feature off', async () => {
    await setup(Plan.pro);
    await db.withTenant(scope.tenantId, (tx) =>
      tx.featureSetting.create({
        data: { tenantId: scope.tenantId, feature: FeatureKey.ocr_id_card, enabled: false },
      }),
    );
    const reader = vi.fn<ReadImage>(() => Promise.resolve(document));
    expect(await run(reader)).toEqual({ kind: ReadingKind.idDocument });
    expect(reader).toHaveBeenCalledWith(expect.objectContaining({ kinds: [] }));
    expect(await readings()).toEqual([]);
  });
});

describe('outside the plan', () => {
  it('below Pro only the kind is read, never the fields (H-309)', async () => {
    for (const plan of [Plan.essencial, Plan.agenda]) {
      await setup(plan);
      const reader = vi.fn<ReadImage>(() => Promise.resolve(document));
      expect(await run(reader)).toEqual({ kind: ReadingKind.idDocument });
      expect(reader).toHaveBeenCalledWith(expect.objectContaining({ kinds: [] }));
      expect(await readings()).toEqual([]);
    }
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
    expect(await run(reader)).toEqual({ kind: ReadingKind.medicalRequest });
    expect(reader.mock.calls[0]?.[0].kinds).not.toContain(ReadingKind.medicalRequest);
    expect(await readings()).toEqual([]);
    await db.withTenant(scope.tenantId, (tx) =>
      tx.featureSetting.create({
        data: { tenantId: scope.tenantId, feature: FeatureKey.ocr_medical_request, enabled: true },
      }),
    );
    expect(await run(reader)).toEqual({ kind: ReadingKind.medicalRequest });
    expect((await readings())[0]).toMatchObject({ kind: 'medical_request' });
  });
});
