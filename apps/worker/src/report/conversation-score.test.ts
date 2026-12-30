import { randomUUID } from 'node:crypto';
import type { AiGateway } from '@app/ai';
import {
  ConversationProblem,
  createDb,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  type Db,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { scoreTenantDay } from './conversation-score.ts';

// H-299: the daily score with a fake judge on the real database. Day: 2027-01-10 (São Paulo).

const db: Db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-11T09:00:00Z');
const DAY = new Date('2027-01-10T00:00:00Z');
const IN_DAY = new Date('2027-01-10T12:00:00Z');
const DAY_BEFORE = new Date('2027-01-09T12:00:00Z');
const NAME = 'Ana Souza';
const ASKED = `oi, sou a ${NAME}, aceita convênio?`;

async function tenant(): Promise<string> {
  const data = { name: 'Nota (fictício)', slug: `cs-${randomUUID()}` };
  return (await db.client.tenant.create({ data })).id;
}

interface Talk {
  personal?: boolean;
  at?: Date;
  authors?: readonly MessageAuthor[];
}
const BOTH = [MessageAuthor.patient, MessageAuthor.ai] as const;

function talk(tenantId: string, { personal = false, at = IN_DAY, authors = BOTH }: Talk = {}) {
  return db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: NAME, personal },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    for (const [index, author] of authors.entries()) {
      const inbound = author === MessageAuthor.patient;
      await tx.message.create({
        data: {
          tenantId,
          channelId: channel.id,
          conversationId: conversation.id,
          direction: inbound ? MessageDirection.inbound : MessageDirection.outbound,
          author,
          type: MessageType.text,
          text: inbound ? ASKED : 'Quinta tenho 9h.',
          status: inbound ? MessageStatus.received : MessageStatus.sent,
          createdAt: new Date(at.getTime() + index),
        },
      });
    }
    return conversation.id;
  });
}

/** Answers every question with the same probability per problem; null is Jev not answering. */
function judge(sure: readonly string[] | null, seen: unknown[] = []): Pick<AiGateway, 'judge'> {
  const ask = (_scope: unknown, { state, questions }: { state: unknown; questions: object }) => {
    seen.push(state);
    return Promise.resolve(
      Object.fromEntries(
        Object.keys(questions).map((id) => [
          id,
          sure && { kind: 'noul', probability: sure.includes(id) ? 0.95 : 0.02 },
        ]),
      ),
    );
  };
  return { judge: ask as unknown as AiGateway['judge'] };
}

const scoresOf = (tenantId: string) =>
  db.withTenant(tenantId, (tx) => tx.conversationScore.findMany());

describe('daily conversation score (H-299)', () => {
  it('scores the day once, with the reasons, from lines without names', async () => {
    const tenantId = await tenant();
    const conversationId = await talk(tenantId);
    const seen: unknown[] = [];
    const deps = { db, gateway: judge([ConversationProblem.ignored], seen) };
    expect(await scoreTenantDay(deps, { tenantId, now: NOW })).toBe(1);
    const problems = [ConversationProblem.ignored];
    expect(await scoresOf(tenantId)).toMatchObject([
      { conversationId, day: DAY, score: 7, problems },
    ]);
    expect(seen).toEqual([
      {
        conversa: ['pessoa: oi, sou a [nome], aceita convênio?', 'consultório: Quinta tenho 9h.'],
      },
    ]);
    expect(await scoreTenantDay(deps, { tenantId, now: NOW })).toBe(0);
  });

  it('leaves out personal contacts, other days and talks without both sides', async () => {
    const tenantId = await tenant();
    await talk(tenantId, { personal: true });
    await talk(tenantId, { at: DAY_BEFORE });
    await talk(tenantId, { authors: [MessageAuthor.patient, MessageAuthor.human] });
    await talk(tenantId, { authors: [MessageAuthor.ai] });
    expect(await scoreTenantDay({ db, gateway: judge([]) }, { tenantId, now: NOW })).toBe(0);
  });

  it('no score when Jev does not answer; the next run tries again', async () => {
    const tenantId = await tenant();
    await talk(tenantId);
    expect(await scoreTenantDay({ db, gateway: judge(null) }, { tenantId, now: NOW })).toBe(0);
    expect(await scoreTenantDay({ db, gateway: judge([]) }, { tenantId, now: NOW })).toBe(1);
    expect(await scoresOf(tenantId)).toMatchObject([{ score: 10, problems: [] }]);
  });
});
