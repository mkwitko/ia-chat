import { createDb, KnowledgeDocumentKind } from '@app/db';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadReference, patientQuery } from './reference.ts';

// H-78: the turn gets the chunks that match the patient's words, from its own tenant only.

const url = process.env.DATABASE_URL ?? '';
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const db = createDb(url);

const MATERIAL = {
  parking: 'Temos estacionamento conveniado na rua de trás, é só pedir o selo na recepção.',
  first: 'Na primeira sessão conversamos sobre o histórico e fazemos uma avaliação postural.',
  payment: 'Aceitamos Pix, cartão de débito e crédito em até três vezes.',
};
const OTHER = 'Estacionamento próprio com manobrista na garagem do prédio.';

const newTenant = async (name: string) =>
  (await db.client.tenant.create({ data: { name, slug: `material-${randomUUID()}` } })).id;

let tenantA = '';
let tenantB = '';

async function addMaterial(tenantId: string, texts: string[]) {
  await db.withTenant(tenantId, async (tx) => {
    const document = await tx.knowledgeDocument.create({
      data: { tenantId, name: 'FAQ', kind: KnowledgeDocumentKind.text, sizeBytes: 1, chars: 1 },
    });
    await tx.knowledgeChunk.createMany({
      data: texts.map((text, position) => ({ tenantId, documentId: document.id, position, text })),
    });
  });
}

beforeAll(async () => {
  tenantA = await newTenant('Material A (teste)');
  tenantB = await newTenant('Material B (teste)');
  await addMaterial(tenantA, Object.values(MATERIAL));
  await addMaterial(tenantB, [OTHER]);
});
afterAll(() => db.client.$disconnect());

const search = (tenantId: string, text: string) =>
  db.withTenant(tenantId, (tx) => loadReference(tx, text));

describe('material retrieval (H-78)', () => {
  it('ranks the chunk that answers the question first, with Portuguese stemming', async () => {
    const parking = await search(tenantA, 'Oi! Vocês têm estacionamento perto?');
    expect(parking[0]).toBe(MATERIAL.parking);
    const payment = await search(tenantA, 'aceitam cartão?');
    expect(payment[0]).toBe(MATERIAL.payment);
  });

  it("never returns another tenant's material", async () => {
    const parking = await search(tenantA, 'estacionamento com manobrista');
    expect(parking).not.toContain(OTHER);
  });

  it('returns nothing for a greeting or for query syntax', async () => {
    expect(await search(tenantA, 'oi')).toEqual([]);
    expect(await search(tenantA, "!(&|:*) ' ")).toEqual([]);
  });

  it('reads the last patient messages only', () => {
    expect(
      patientQuery([
        { role: 'user', content: 'primeira' },
        { role: 'assistant', content: 'resposta' },
        { role: 'user', content: 'segunda' },
        { role: 'user', content: 'terceira' },
      ]),
    ).toBe('segunda terceira');
  });
});
