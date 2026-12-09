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

  it('never shows the judge review to the owner, even when it is on and graded (H-113)', async () => {
    await ctx.db.client.tenant.update({
      where: { id: tenantId },
      data: { qualityReviewEnabled: true },
    });
    const conversationId = await newConversation(ctx, tenantId);
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.qualityReview.create({
        data: { tenantId, conversationId, weekStart: WEEK, passed: false, failures: ['too_long'] },
      }),
    );
    expect(Object.keys((await get()).json<object>())).not.toContain('review');
    expect(JSON.stringify((await get()).json())).not.toContain('too_long');
  });

  it("H-134: counts the week's answers by option, only with the survey on", async () => {
    expect((await get()).json<{ week: object }>().week).toMatchObject({ satisfaction: null });
    await ctx.db.withTenant(tenantId, async (tx) => {
      await tx.featureSetting.create({
        data: { tenantId, feature: 'satisfaction_survey', enabled: true },
      });
      const contact = await tx.contact.create({ data: { tenantId, bsuid: 'BR.SAT1' } });
      const professional = await tx.professional.create({ data: { tenantId, name: 'Dra. X' } });
      const service = await tx.service.create({
        data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 10_000 },
      });
      const ids = { tenantId, contactId: contact.id };
      const inWeek = new Date(WEEK.getTime() + 86_400_000);
      for (const [index, score] of [3, 3, 1, 2].entries()) {
        const startsAt = new Date(WEEK.getTime() + index * 3_600_000);
        const appointment = await tx.appointment.create({
          data: {
            ...ids,
            professionalId: professional.id,
            serviceId: service.id,
            startsAt,
            endsAt: new Date(startsAt.getTime() + 3_600_000),
            status: 'completed',
          },
        });
        await tx.satisfactionResponse.create({
          data: { ...ids, appointmentId: appointment.id, score, createdAt: inWeek },
        });
      }
    });
    expect((await get()).json<{ week: object }>().week).toMatchObject({
      satisfaction: { great: 2, good: 1, poor: 1 },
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
