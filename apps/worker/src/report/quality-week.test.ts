import { randomUUID } from 'node:crypto';
import { Feature } from '@app/core';
import {
  KnowledgeSource,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  TurnState,
  createDb,
  type Db,
  type Tx,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { turnOnFeature } from '../feature-fixture.ts';
import { recordQualityWeek } from './quality-week.ts';

// H-59: counts only. The week is Mon 2027-01-04 to Sun 01-10 (São Paulo); the run is Monday 08:00.

const db: Db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-11T11:00:00Z');
const MONDAY = new Date('2027-01-04T00:00:00Z');
const IN_WEEK = new Date('2027-01-05T12:00:00Z');
const AFTER_IN_WEEK = new Date('2027-01-05T12:02:00Z');
const BEFORE_WEEK = new Date('2027-01-02T12:00:00Z');
const SECRET = 'Estou com dor nas costas desde ontem';

interface Chat {
  tenantId: string;
  channelId: string;
}

async function setup(): Promise<Chat> {
  const tenant = await db.client.tenant.create({
    data: { name: 'Qualidade (fictício)', slug: `ql-${randomUUID()}` },
  });
  await turnOnFeature(db, tenant.id, Feature.qualityReport);
  const channelId = await db.withTenant(tenant.id, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId: tenant.id, kind: 'cloud_api' } });
    return channel.id;
  });
  return { tenantId: tenant.id, channelId };
}

interface Say {
  author: MessageAuthor;
  at: Date;
}

/** A conversation with one message per entry; returns its id. */
async function chat(tx: Tx, { tenantId, channelId }: Chat, messages: Say[]): Promise<string> {
  const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
  const conversation = await tx.conversation.create({
    data: { tenantId, channelId, contactId: contact.id },
  });
  for (const { author, at } of messages) {
    await tx.message.create({
      data: {
        tenantId,
        channelId,
        conversationId: conversation.id,
        direction:
          author === MessageAuthor.patient ? MessageDirection.inbound : MessageDirection.outbound,
        author,
        type: MessageType.text,
        text: SECRET,
        status: MessageStatus.sent,
        createdAt: at,
      },
    });
  }
  return conversation.id;
}

const patient = (at: Date): Say => ({ author: MessageAuthor.patient, at });
const assistant = (at: Date): Say => ({ author: MessageAuthor.ai, at });

async function saved(tenantId: string) {
  await db.withTenant(tenantId, (tx) => recordQualityWeek(tx, { tenantId, now: NOW }));
  return db.withTenant(tenantId, (tx) => tx.qualityWeek.findMany());
}

describe('weekly quality summary', () => {
  it('counts conversations, unanswered ones and first response from rows', async () => {
    const ctx = await setup();
    await db.withTenant(ctx.tenantId, async (tx) => {
      await chat(tx, ctx, [patient(IN_WEEK), assistant(AFTER_IN_WEEK)]);
      await chat(tx, ctx, [patient(IN_WEEK)]);
      await chat(tx, ctx, [patient(BEFORE_WEEK), assistant(BEFORE_WEEK)]);
    });
    const [week] = await saved(ctx.tenantId);
    expect(week).toMatchObject({
      conversations: 2,
      unanswered: 1,
      handedOff: 0,
      firstResponseSample: 1,
      firstResponseMedianSeconds: 120,
    });
    expect(week?.weekStart).toEqual(MONDAY);
  });

  it('counts a handoff and a validation block, and keeps no message text', async () => {
    const ctx = await setup();
    await db.withTenant(ctx.tenantId, async (tx) => {
      const id = await chat(tx, ctx, [patient(IN_WEEK), assistant(AFTER_IN_WEEK)]);
      await tx.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          actorType: 'assistant',
          action: 'conversation.control_changed',
          entity: 'conversation',
          entityId: id,
          after: { control: 'human', reason: 'agent_handoff' },
          createdAt: AFTER_IN_WEEK,
        },
      });
      await tx.turn.create({
        data: {
          tenantId: ctx.tenantId,
          conversationId: id,
          version: 1,
          state: TurnState.sent,
          validationBlocked: true,
          startedAt: IN_WEEK,
        },
      });
    });
    const weeks = await saved(ctx.tenantId);
    expect(weeks[0]).toMatchObject({ handedOff: 1, validationBlocks: 1 });
    expect(JSON.stringify(weeks)).not.toContain(SECRET);
  });

  it('suggests the most repeated unanswered question first, skipping answered ones', async () => {
    const ctx = await setup();
    const item = (question: string, answer: string | null = null) => ({
      tenantId: ctx.tenantId,
      question,
      answer,
      source: KnowledgeSource.unanswered,
      createdAt: IN_WEEK,
    });
    await db.withTenant(ctx.tenantId, (tx) =>
      tx.knowledgeItem.createMany({
        data: [
          item('Aceita convênio?'),
          item('Tem estacionamento?'),
          item('tem estacionamento? '),
          item('Atende domingo?', 'Não.'),
        ],
      }),
    );
    const [week] = await saved(ctx.tenantId);
    expect(week?.suggestions).toMatchObject([{ count: 2 }, { count: 1 }]);
  });

  it('rewrites the same week on a second run', async () => {
    const ctx = await setup();
    await saved(ctx.tenantId);
    expect(await saved(ctx.tenantId)).toHaveLength(1);
  });
});
