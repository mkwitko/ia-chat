import { dbUsageStore } from '@app/ai';
import { createDb, InsightQuery } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import { Period } from '../period.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// JOR-06 (H-133): catalog questions only; the model (fake here, nothing billed) only picks an id
// and a period; a question outside the catalog queries nothing.

const ASK = '/api/insights/ask';
const steps: Step[] = [];
let ctx: TestContext;
let owner: string;
let receptionist: string;

beforeAll(async () => {
  const store = dbUsageStore(createDb(process.env.DATABASE_URL ?? ''));
  ctx = await startTestApp(undefined, { simulatorGateway: fakeGateway(steps, store).gateway });
  owner = await signUpVerified(ctx);
  const tenantId = await createTenant(ctx, owner);
  await grantAi(ctx, tenantId);
  receptionist = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.receptionist });
});
afterAll(() => ctx.app.close());

const get = (url: string, cookie = owner) =>
  ctx.app.inject({ method: 'GET', url, headers: { cookie } });
const ask = (text: string, pick: object) => {
  steps.push({ text: JSON.stringify(pick) });
  return ctx.app.inject({
    method: 'POST',
    url: ASK,
    headers: { cookie: owner },
    payload: { text },
  });
};

describe('GET /api/insights/:queryId', () => {
  it('answers a catalog id from SQL', async () => {
    const response = await get(`/api/insights/${InsightQuery.awaitingReply}?period=month`);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      period: Period.month,
      answer: { queryId: InsightQuery.awaitingReply, total: 0, people: [], minSample: 5 },
    });
  });

  it('refuses an id outside the catalog and a bad period with 400', async () => {
    expect((await get('/api/insights/drop_table')).statusCode).toBe(400);
    expect((await get(`/api/insights/${InsightQuery.awaitingReply}?period=ever`)).statusCode).toBe(
      400,
    );
  });

  it('is for members who see Resultados only', async () => {
    const response = await get(`/api/insights/${InsightQuery.awaitingReply}`, receptionist);
    expect(response.statusCode).toBe(403);
  });
});

describe('GET /api/insights/digest (H-170)', () => {
  it('returns the four counts and the next actions of an empty week, numbers only', async () => {
    const response = await get('/api/insights/digest');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      newContacts: 0,
      booked: 0,
      interested: 0,
      emptySlots: 0,
      actions: [],
    });
  });

  it('is for members who see Resultados only', async () => {
    expect((await get('/api/insights/digest', receptionist)).statusCode).toBe(403);
  });
});

describe('POST /api/insights/ask', () => {
  it('the model picks the id and the period; the answer comes from SQL', async () => {
    const response = await ask('quem perguntou preço e sumiu no mês passado?', {
      queryId: InsightQuery.priceNoBooking,
      period: Period.lastMonth,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      understood: true,
      period: Period.lastMonth,
      answer: { queryId: InsightQuery.priceNoBooking, total: 0 },
    });
  });

  it('a question outside the catalog queries nothing', async () => {
    const response = await ask('qual paciente tem dor nas costas?', {
      queryId: 'none',
      period: Period.month,
    });
    expect(response.json()).toEqual({ understood: false });
  });

  it('an id the model invents is refused before any query', async () => {
    const response = await ask('quanto faturei?', { queryId: 'revenue', period: Period.month });
    expect(response.statusCode).toBe(502);
    expect(response.json()).not.toHaveProperty('answer');
  });
});

describe('GET /api/results/journey', () => {
  it('returns the journey questions of the period, counts only', async () => {
    const response = await get('/api/results/journey?period=last_90_days');
    expect(response.statusCode).toBe(200);
    const body = response.json<{ answers: { queryId: string; people: unknown }[] }>();
    expect(body.answers.map((one) => one.queryId)).toEqual([
      InsightQuery.conversionByStage,
      InsightQuery.abandonmentByStage,
      InsightQuery.leadsByService,
      InsightQuery.bookingsBySource,
      InsightQuery.occupancyByDayPeriod,
      InsightQuery.unansweredQuestions,
    ]);
    expect(body.answers.every((one) => one.people === null)).toBe(true);
  });
});
