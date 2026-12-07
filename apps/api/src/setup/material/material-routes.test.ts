import { dbUsageStore } from '@app/ai';
import { createDb, KnowledgeDocumentKind } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fakeGateway, type Step } from '../../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../../test-support.ts';
import { PROFILE_NOTE } from '../faq-suggestion.ts';
import { MaterialError } from './extract.ts';
import { SITE_UNREADABLE } from './site.ts';

// H-78: the professional's own material: upload, list as cards, remove, draft questions from it.

const PATH = '/api/knowledge/sources';
const FAQ =
  'Perguntas do consultório. Temos estacionamento conveniado na rua de trás. Na primeira sessão conversamos sobre o histórico.';
const SITE_HTML = `<html><head><title>Clínica Exemplo</title></head><body><p>${FAQ}</p></body></html>`;
const steps: Step[] = [];
const fetched: string[] = [];
let ctx: TestContext;
let owner: string;
let other: string;
let tenantId: string;

beforeAll(async () => {
  const store = dbUsageStore(createDb(process.env.DATABASE_URL ?? ''));
  ctx = await startTestApp(undefined, {
    simulatorGateway: fakeGateway(steps, store).gateway,
    prefillFetch: (url) => {
      fetched.push(url);
      return Promise.resolve(SITE_HTML);
    },
  });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  await grantAi(ctx, tenantId);
  other = await signUpVerified(ctx);
  await createTenant(ctx, other);
});
afterAll(() => ctx.app.close());

const post = (url: string, payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const list = async (cookie = owner) =>
  (await ctx.app.inject({ method: 'GET', url: PATH, headers: { cookie } })).json<{
    sources: { id: string; name: string; kind: string; questions: number; sizeBytes: number }[];
  }>().sources;
const file = (name: string, text: string) => ({
  kind: 'file',
  name,
  data: Buffer.from(text).toString('base64'),
});

describe('material sources', () => {
  it('stores a file and pasted text as chunks, never the file, and lists them as cards', async () => {
    expect((await post(PATH, file('duvidas.txt', FAQ))).statusCode).toBe(201);
    const pasted = await post(PATH, { kind: 'text', name: 'Política de faltas', text: FAQ });
    expect(pasted.statusCode).toBe(201);
    const sources = await list();
    expect(sources.map((source) => [source.name, source.kind, source.questions])).toEqual([
      ['Política de faltas', KnowledgeDocumentKind.text, 0],
      ['duvidas.txt', KnowledgeDocumentKind.text, 0],
    ]);
    const chunks = await ctx.db.withTenant(tenantId, (tx) => tx.knowledgeChunk.count());
    expect(chunks).toBe(2);
  });

  it('imports an https page of the site and refuses http', async () => {
    const site = await post(PATH, { kind: 'site', url: 'https://clinica.example/duvidas/' });
    expect(site.statusCode).toBe(201);
    expect(site.json()).toMatchObject({ name: 'clinica.example/duvidas', kind: 'site' });
    const http = await post(PATH, { kind: 'site', url: 'http://clinica.example/' });
    expect(http.json()).toEqual({ error: SITE_UNREADABLE });
    expect(fetched).toEqual(['https://clinica.example/duvidas/']);
  });

  it('explains what it refuses: patient data, no text, wrong type', async () => {
    const records = await post(PATH, file('lista.txt', `${FAQ} CPF 123.456.789-00`));
    expect([records.statusCode, records.json()]).toEqual([
      422,
      { error: MaterialError.patientData },
    ]);
    expect((await post(PATH, file('vazio.txt', 'oi'))).json()).toEqual({
      error: MaterialError.noText,
    });
    expect((await post(PATH, file('planilha.xlsx', FAQ))).json()).toEqual({
      error: MaterialError.unsupported,
    });
  });

  it("keeps each tenant's sources apart", async () => {
    expect(await list(other)).toEqual([]);
    const [mine] = await list();
    const removed = await ctx.app.inject({
      method: 'DELETE',
      url: `${PATH}/${mine?.id ?? ''}`,
      headers: { cookie: other },
    });
    expect(removed.statusCode).toBe(404);
  });

  it('drafts questions from the material with the price guard, and links what is approved', async () => {
    const items = [
      { question: 'Tem estacionamento?', answer: 'Sim, conveniado na rua de trás.', fonte: 1 },
      { question: 'Quanto custa?', answer: 'A sessão custa R$ 200.', fonte: 9 },
    ];
    steps.push({ text: JSON.stringify({ items }) });
    const drafts = await post('/api/knowledge/generate', { from: 'material' });
    const firstSource = (
      await ctx.db.withTenant(tenantId, (tx) =>
        tx.knowledgeDocument.findFirst({ orderBy: { createdAt: 'asc' } }),
      )
    )?.id;
    expect(drafts.json()).toEqual({
      items: [
        { question: 'Tem estacionamento?', answer: items[0]?.answer, documentId: firstSource },
        { question: 'Quanto custa?', answer: PROFILE_NOTE },
      ],
    });
    expect(await ctx.db.withTenant(tenantId, (tx) => tx.knowledgeItem.count())).toBe(0);
    const approved = await post('/api/knowledge', {
      question: 'Tem estacionamento?',
      answer: 'Sim.',
      documentId: firstSource,
    });
    expect(approved.statusCode).toBe(201);
    const counts = Object.fromEntries((await list()).map((s) => [s.id, s.questions]));
    expect(counts[firstSource ?? '']).toBe(1);
  });

  it('removes a source with its chunks and keeps the approved questions', async () => {
    const sources = await list();
    for (const source of sources)
      await ctx.app.inject({
        method: 'DELETE',
        url: `${PATH}/${source.id}`,
        headers: { cookie: owner },
      });
    expect(await list()).toEqual([]);
    const left = await ctx.db.withTenant(tenantId, async (tx) => ({
      chunks: await tx.knowledgeChunk.count(),
      items: await tx.knowledgeItem.count({ where: { documentId: null } }),
    }));
    expect(left).toEqual({ chunks: 0, items: 1 });
    expect((await post('/api/knowledge/generate', { from: 'material' })).statusCode).toBe(422);
  });
});
