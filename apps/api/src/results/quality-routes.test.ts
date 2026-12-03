import { KnowledgeSource, Plan } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-59: the owner reads the latest weekly summary; it is a Pro feature the owner can turn off.

let ctx: TestContext;
let owner: string;
let tenantId: string;
let openId = '';
let answeredId = '';

const PATH = '/api/results/quality';
const WEEK = new Date('2027-01-04T00:00:00Z');
const get = () => ctx.app.inject({ method: 'GET', url: PATH, headers: { cookie: owner } });

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

describe('GET /api/results/quality', () => {
  it('answers 403 feature_off below Pro', async () => {
    const response = await get();
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ error: 'feature_off' });
  });

  it('answers an empty state before the first week, then the latest week', async () => {
    await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { plan: Plan.pro } });
    expect((await get()).json()).toMatchObject({ week: null });

    await ctx.db.withTenant(tenantId, async (tx) => {
      const open = await tx.knowledgeItem.create({
        data: { tenantId, question: 'Aceita convênio?', source: KnowledgeSource.unanswered },
      });
      const answered = await tx.knowledgeItem.create({
        data: {
          tenantId,
          question: 'Tem vaga?',
          answer: 'Sim.',
          source: KnowledgeSource.unanswered,
        },
      });
      openId = open.id;
      answeredId = answered.id;
      await tx.qualityWeek.create({
        data: {
          tenantId,
          weekStart: WEEK,
          conversations: 10,
          handedOff: 2,
          unanswered: 1,
          validationBlocks: 0,
          firstResponseSample: 8,
          firstResponseMedianSeconds: 90,
          suggestions: [
            { knowledgeItemId: openId, count: 3 },
            { knowledgeItemId: answeredId, count: 2 },
          ],
        },
      });
    });
    const { week } = (await get()).json<{ week: Record<string, unknown> }>();
    expect(week).toMatchObject({
      weekStart: '2027-01-04',
      conversations: 10,
      handedOff: 2,
      firstResponse: { sample: 8, medianSeconds: 90 },
      suggestions: [{ id: openId, question: 'Aceita convênio?', count: 3 }],
    });
  });

  it('shows the weekly review only once the operator turns it on (H-79)', async () => {
    expect((await get()).json()).toMatchObject({ review: null });
    await ctx.db.client.tenant.update({
      where: { id: tenantId },
      data: { qualityReviewEnabled: true },
    });
    const conversationId = await newConversation(ctx, tenantId);
    const passedId = await newConversation(ctx, tenantId);
    await ctx.db.withTenant(tenantId, async (tx) => {
      await tx.qualityReview.createMany({
        data: [
          { tenantId, conversationId, weekStart: WEEK, passed: false, failures: ['too_long'] },
          { tenantId, conversationId: passedId, weekStart: WEEK, passed: true },
        ],
      });
      await tx.answerRating.create({
        data: {
          tenantId,
          conversationId,
          messageId: conversationId,
          reason: 'too_long',
          createdAt: new Date('2027-01-05T12:00:00Z'),
        },
      });
    });
    expect((await get()).json()).toMatchObject({
      review: {
        weeks: [{ weekStart: '2027-01-04', reviewed: 2, passed: 1 }],
        topFailures: [{ kind: 'too_long', count: 2 }],
        worst: [{ conversationId, name: 'Paciente Fictício', failures: ['too_long'] }],
      },
    });
  });

  it('is off after the owner turns the feature off', async () => {
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.featureSetting.create({
        data: { tenantId, feature: 'quality_report', enabled: false },
      }),
    );
    expect((await get()).statusCode).toBe(403);
  });
});
