import { randomUUID } from 'node:crypto';
import { QUALITY_REVIEW_LIMITS, type Chat } from '@app/ai';
import {
  FailureKind,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  createDb,
  type Db,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { reviewTenants, reviewTenantWeek } from './quality-review.ts';

// H-79: the weekly review with a fake judge on the real database. Week: Mon 2027-01-04 to Sun
// 01-10 (São Paulo); the run is Monday 2027-01-11.

const db: Db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-11T13:00:00Z');
const MONDAY = new Date('2027-01-04T00:00:00Z');
const IN_WEEK = new Date('2027-01-05T12:00:00Z');
const SECRET = 'Ana Souza, a avaliação custa R$ 180.';
const FAIL = JSON.stringify({ verdict: 'fail', failures: ['too_long'], note: 'Ana Souza' });

async function tenantWith(conversations: number, enabled = true): Promise<string> {
  const tenant = await db.client.tenant.create({
    data: { name: 'Revisão (fictício)', slug: `qr-${randomUUID()}`, qualityReviewEnabled: enabled },
  });
  await db.withTenant(tenant.id, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId: tenant.id, kind: 'cloud_api' } });
    for (let i = 0; i < conversations; i += 1) {
      const contact = await tx.contact.create({
        data: { tenantId: tenant.id, bsuid: `BR.${randomUUID()}`, name: 'Ana Souza' },
      });
      const conversation = await tx.conversation.create({
        data: { tenantId: tenant.id, channelId: channel.id, contactId: contact.id },
      });
      await tx.message.create({
        data: {
          tenantId: tenant.id,
          channelId: channel.id,
          conversationId: conversation.id,
          direction: MessageDirection.outbound,
          author: MessageAuthor.ai,
          type: MessageType.text,
          text: SECRET,
          status: MessageStatus.sent,
          createdAt: IN_WEEK,
        },
      });
    }
  });
  return tenant.id;
}

function fakeJudge(prompts: string[], answer = FAIL): Chat {
  return ({ prompt }) => {
    prompts.push(prompt);
    return Promise.resolve({ text: answer, usage: { input: 1_000, output: 50 } });
  };
}

const quiet = () => undefined;

describe('weekly quality review (H-79)', () => {
  it('grades the week, stores no text and sends the judge anonymized lines', async () => {
    const tenantId = await tenantWith(2);
    const prompts: string[] = [];
    const deps = { db, chat: fakeJudge(prompts), log: quiet };
    expect(await reviewTenantWeek(deps, { tenantId, now: NOW })).toBe(2);
    const rows = await db.withTenant(tenantId, (tx) => tx.qualityReview.findMany());
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      weekStart: MONDAY,
      passed: false,
      failures: [FailureKind.too_long],
      neurons: 37,
    });
    expect(JSON.stringify(rows)).not.toContain('Ana');
    expect(prompts.join('\n')).toContain('[nome], a avaliação custa R$ 180.');
    expect(prompts.join('\n')).not.toContain('Ana Souza');
    // A second run in the same week grades nothing again.
    expect(await reviewTenantWeek(deps, { tenantId, now: NOW })).toBe(0);
  });

  it('stops at the weekly conversation cap', async () => {
    const tenantId = await tenantWith(QUALITY_REVIEW_LIMITS.conversationsPerWeek + 2);
    const prompts: string[] = [];
    await reviewTenantWeek({ db, chat: fakeJudge(prompts), log: quiet }, { tenantId, now: NOW });
    expect(prompts).toHaveLength(QUALITY_REVIEW_LIMITS.conversationsPerWeek);
  });

  it('a judge failure stores nothing and logs no content', async () => {
    const tenantId = await tenantWith(1);
    const logs: object[] = [];
    const broken: Chat = () => Promise.reject(new Error(SECRET));
    const log = (fields: object) => {
      logs.push(fields);
    };
    expect(await reviewTenantWeek({ db, chat: broken, log }, { tenantId, now: NOW })).toBe(0);
    expect(JSON.stringify(logs)).not.toContain('Ana');
  });

  it('only tenants the operator turned on are swept', async () => {
    const on = await tenantWith(0);
    const off = await tenantWith(0, false);
    const tenants = await reviewTenants(db);
    expect(tenants).toContain(on);
    expect(tenants).not.toContain(off);
  });
});
