import { randomUUID } from 'node:crypto';
import { dbUsageStore } from '@app/ai';
import { createDb, KnowledgeSource } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BLANK_CHANGE } from '../../../../packages/core/src/config-text/fixture.ts';
import { Role } from '../auth/access.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';
import { troubleOf } from './signals.ts';

// H-285: suggestions follow what goes wrong in this account only, and stop when it is solved.

const BASE = '/api/config-by-text';
const QUESTION = 'atende criança?';
const SECRET = 'palavras do profissional';
const steps: Step[] = [];
let ctx: TestContext;
let cookie: string;
let tenantId: string;

beforeAll(async () => {
  const store = dbUsageStore(createDb(process.env.DATABASE_URL ?? ''));
  ctx = await startTestApp(undefined, { simulatorGateway: fakeGateway(steps, store).gateway });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await grantAi(ctx, tenantId);
});
afterAll(() => ctx.app.close());

const post = (path: string, payload: object, as = cookie) =>
  ctx.app.inject({ method: 'POST', url: `${BASE}${path}`, headers: { cookie: as }, payload });
interface Tip {
  key: string;
  text: string;
}
const tips = async (as = cookie): Promise<Tip[]> => {
  const url = `${BASE}/gaps`;
  const response = await ctx.app.inject({ method: 'GET', url, headers: { cookie: as } });
  return response.json<{ tips: Tip[] }>().tips;
};
const keys = async () => (await tips()).map(({ key }) => key);

describe('the chat learns from what failed', () => {
  it('a card discarded and a request refused add up; applying clears it', async () => {
    expect(await keys()).toEqual([]);
    await post('/discard', { kinds: ['faq_add'] });
    await post('/discard', { kinds: ['time_off'] });
    expect(await keys()).toEqual([]);
    const change = { ...BLANK_CHANGE, kind: 'time_off' };
    steps.push({ text: JSON.stringify({ reply: 'ok', changes: [change], screens: [] }) });
    const answer = await post('/chat', { messages: [{ role: 'owner', text: SECRET }] });
    expect(answer.json()).not.toHaveProperty('refused');
    expect(await keys()).toEqual(['trouble:time_off']);

    const rows = await ctx.db.withTenant(tenantId, (tx) => tx.auditLog.findMany());
    expect(JSON.stringify(rows)).not.toContain(SECRET);
  });

  it('a kind that went in since is solved; one that failed after it is not', () => {
    const failed = { kinds: ['time_off' as const], applied: 0, outcome: 'refused' as const };
    const applied = { kinds: ['time_off' as const], applied: 1 };
    expect(troubleOf([applied, failed, failed])).toEqual([]);
    expect(troubleOf([failed, failed, applied])).toEqual(['time_off']);
    expect(troubleOf([failed, applied, failed])).toEqual([]);
  });

  it('a suggestion closed does not come back', async () => {
    expect((await post('/tips/dismiss', { key: 'trouble:time_off' })).statusCode).toBe(200);
    expect(await keys()).toEqual([]);
    expect((await post('/tips/dismiss', { key: 'Um texto livre' })).statusCode).toBe(400);
  });
});

describe('questions the assistant could not answer', () => {
  it('are suggested, and the answer given in the chat closes them', async () => {
    const ids = await ctx.db.withTenant(tenantId, async (tx) => {
      const data = { tenantId, question: QUESTION, source: KnowledgeSource.unanswered };
      const rows = [
        await tx.knowledgeItem.create({ data: { ...data, active: false } }),
        await tx.knowledgeItem.create({ data: { ...data, active: false } }),
      ];
      return rows.map(({ id }) => id);
    });
    const [tip] = await tips();
    expect(tip?.text).toContain(QUESTION);
    expect(tip?.text).toContain('2 vezes');

    const change = { kind: 'faq_add', question: 'Atende criança?', answer: 'Sim.' };
    const answer = await post('/apply', { changes: [{ ...change, pendingIds: ids }] });
    expect(answer.json()).toEqual({ applied: 1 });
    expect(await tips()).toEqual([]);
  });

  it('or are dropped from the chat', async () => {
    const id = await ctx.db.withTenant(tenantId, async (tx) => {
      const data = { tenantId, question: 'tem wifi?', source: KnowledgeSource.unanswered };
      return (await tx.knowledgeItem.create({ data: { ...data, active: false } })).id;
    });
    const change = { kind: 'remove', what: 'unanswered', target: id };
    expect((await post('/apply', { changes: [change] })).json()).toEqual({ applied: 1 });
    expect(await tips()).toEqual([]);
  });
});

describe('who sees it', () => {
  it("another account has its own suggestions; a professional can't answer for the owner", async () => {
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Ana Fictícia' } }),
    );
    await post('/discard', { kinds: ['service'] });
    await post('/discard', { kinds: ['service'] });
    expect(await keys()).toEqual(['trouble:service']);
    const other = await signUpVerified(ctx);
    await createTenant(ctx, other);
    expect(await tips(other)).toEqual([]);
    const professional = await joinAs(ctx, {
      ownerCookie: cookie,
      tenantId,
      role: Role.professional,
    });
    expect((await post('/discard', { kinds: ['service'] }, professional)).statusCode).toBe(403);
    const dismissed = await post('/tips/dismiss', { key: 'unhappy' }, professional);
    expect(dismissed.statusCode).toBe(403);
  });
});
