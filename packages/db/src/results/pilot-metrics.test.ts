import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Tx } from '../index.ts';
import { PipelineStage } from '../../generated/prisma/enums.ts';
import {
  aiCostMicroUsd,
  leadConversion,
  leadsByStage,
  resolvedByAssistant,
  waitingConversations,
} from './pilot-metrics.ts';

// H-62: spec 11 metrics 2, 4, 7, 11 and 15 on fictitious rows. Imported history (E-24b) must
// never count: each imported row below would change a number if it leaked in.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const JANUARY = { start: new Date('2027-01-01T03:00:00Z'), end: new Date('2027-02-01T03:00:00Z') };
const NOW = new Date('2027-01-20T12:00:00Z');
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR);
const jan = (day: number) => new Date(Date.UTC(2027, 0, day, 12));
const MICRO = 1_000_000n;

interface Talk {
  createdAt: Date;
  inbound: { at: Date; imported?: boolean }[];
  ai?: { at: Date; imported?: boolean };
  humanAt?: Date;
  pendingSince?: Date;
  appointment?: 'scheduled' | 'cancelled';
  bookedLoggedAt?: Date;
}

const TALKS: Talk[] = [
  // new, answered only by the assistant, booked, waiting 3 h on a new message
  {
    createdAt: jan(5),
    inbound: [{ at: jan(5) }, { at: ago(3) }],
    ai: { at: jan(5) },
    pendingSince: ago(3),
    appointment: 'scheduled',
    bookedLoggedAt: jan(15),
  },
  // new, the professional wrote too; booking cancelled; waiting only 1 h
  {
    createdAt: jan(6),
    inbound: [{ at: jan(6) }, { at: ago(1) }],
    ai: { at: jan(6) },
    humanAt: jan(6),
    pendingSince: ago(1),
    appointment: 'cancelled',
  },
  // old contact whose imported history lands in January, "pending" on imported rows only
  {
    createdAt: new Date('2026-12-01T12:00:00Z'),
    inbound: [{ at: ago(5), imported: true }],
    ai: { at: jan(7), imported: true },
    pendingSince: ago(6),
  },
  // created in January, only imported messages: not a new conversation
  { createdAt: jan(8), inbound: [{ at: jan(8), imported: true }], appointment: 'scheduled' },
];

interface Base {
  tenantId: string;
  channelId: string;
  conversationId: string;
  type: 'text';
}

const outbound = (base: Base, author: 'ai' | 'human', at: Date) => ({
  ...base,
  direction: 'outbound' as const,
  author,
  status: 'sent' as const,
  createdAt: at,
});

async function seedTalk(tx: Tx, ids: { tenantId: string; channelId: string }, talk: Talk) {
  const { tenantId, channelId } = ids;
  const contact = await tx.contact.create({
    data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Fictício', createdAt: talk.createdAt },
  });
  const conversation = await tx.conversation.create({
    data: { tenantId, channelId, contactId: contact.id, pendingSince: talk.pendingSince ?? null },
  });
  const base: Base = { tenantId, channelId, conversationId: conversation.id, type: 'text' };
  const rows = [
    ...talk.inbound.map(({ at, imported }) => ({
      ...base,
      direction: 'inbound' as const,
      author: 'patient' as const,
      status: 'received' as const,
      createdAt: at,
      imported: imported ?? false,
    })),
    ...(talk.ai
      ? [{ ...outbound(base, 'ai', talk.ai.at), imported: talk.ai.imported ?? false }]
      : []),
    ...(talk.humanAt ? [outbound(base, 'human', talk.humanAt)] : []),
  ];
  await tx.message.createMany({ data: rows });
  return contact.id;
}

async function seedAgenda(tx: Tx, tenantId: string, contacts: string[]) {
  const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
  const service = await tx.service.create({
    data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
  });
  for (const [index, talk] of TALKS.entries()) {
    const contactId = contacts[index] ?? '';
    if (talk.bookedLoggedAt)
      await tx.contactStageEvent.create({
        data: {
          tenantId,
          contactId,
          toStage: 'booked',
          source: 'derived',
          createdAt: talk.bookedLoggedAt,
        },
      });
    if (!talk.appointment) continue;
    const startsAt = new Date(Date.UTC(2027, 0, 25, 9 + index));
    await tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR),
        status: talk.appointment,
      },
    });
  }
}

let tenantId: string;

beforeAll(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Métricas (fictício)', slug: `pilot-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contacts: string[] = [];
    for (const talk of TALKS)
      contacts.push(await seedTalk(tx, { tenantId, channelId: channel.id }, talk));
    await seedAgenda(tx, tenantId, contacts);
    const usage = { tenantId, task: 'reply', provider: 'test', model: 'fictício' };
    await tx.aiUsage.createMany({
      data: [
        { ...usage, costMicroUsd: MICRO, createdAt: jan(5) },
        { ...usage, costMicroUsd: MICRO, createdAt: jan(6) },
        { ...usage, costMicroUsd: MICRO, createdAt: new Date('2027-02-02T12:00:00Z') },
      ],
    });
  });
});

const read = <T>(fn: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, fn);

describe('pilot metrics 2, 4, 7, 11 and 15 (H-62)', () => {
  it('metric 2: waiting over 2 h on a real message; imported rows never make a conversation wait', async () => {
    expect(await read((tx) => waitingConversations(tx, NOW))).toBe(1);
  });

  it('metric 4: assistant-answered conversations without the professional; imported replies are not answers', async () => {
    expect(await read((tx) => resolvedByAssistant(tx, JANUARY))).toEqual({ part: 1, total: 2 });
  });

  it('metric 7: new contacts that wrote (not imported) with a booking not cancelled', async () => {
    expect(await read((tx) => leadConversion(tx, JANUARY))).toEqual({ part: 1, total: 2 });
  });

  it('metric 15: AI cost inside the period only', async () => {
    expect(await read((tx) => aiCostMicroUsd(tx, JANUARY))).toBe(2n * MICRO);
  });

  it('metric 11: every contact by current stage, with days since entering it', async () => {
    const stages = await read((tx) => leadsByStage(tx, NOW));
    expect(stages.reduce((sum, row) => sum + row.count, 0)).toBe(TALKS.length);
    expect(stages.find((row) => row.stage === PipelineStage.booked)).toEqual({
      stage: PipelineStage.booked,
      count: 2,
      medianDays: 5,
    });
  });
});
