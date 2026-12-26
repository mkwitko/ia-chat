import { randomUUID } from 'node:crypto';
import type { EmailMessage } from '@app/core';
import { createDb } from '@app/db';
import { AlertEvent } from '@app/observability';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { DIGEST_SENT, sendOperatorDigest } from './ops-digest.ts';

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

// Far from every other test's rows: the tables are shared by the platform.
const base = new Date('2031-03-01T12:00:00Z').getTime();
const HOUR = 3_600_000;
const at = (hours: number) => new Date(base + hours * HOUR);
const sent: EmailMessage[] = [];
const run = (hours: number) =>
  sendOperatorDigest({
    db,
    email: {
      send: (message) => {
        sent.push(message);
        return Promise.resolve();
      },
    },
    recipients: ['operador@exemplo.test'],
    panelUrl: 'https://painel.test',
    now: at(hours),
  });
const event = (name: string, hours: number) =>
  db.client.opsEvent.create({ data: { event: name, queue: 'fila', createdAt: at(hours) } });

beforeEach(async () => {
  sent.length = 0;
  const where = { createdAt: { gte: at(-48), lte: at(48) } };
  await db.client.opsEvent.deleteMany({ where });
  await db.client.waitlistEntry.deleteMany({ where });
});

it('sends one e-mail with counts, then only what is new (H-249)', async () => {
  await event(AlertEvent.deadLetter, -2);
  await event(AlertEvent.deadLetter, -1);
  expect(await run(0)).toBe(true);
  expect(sent[0]?.text).toContain('2x dead_letter · fila');
  expect(await run(1)).toBe(false);
  await event(AlertEvent.deadLetter, 1.5);
  expect(await run(2)).toBe(true);
  expect(sent[1]?.text).toContain('1x dead_letter');
  expect(sent[1]?.text).not.toContain(DIGEST_SENT);
});

it('a database restart alone sends nothing; an access request does, without the address', async () => {
  await event(AlertEvent.queueError, -1);
  expect(await run(0)).toBe(false);
  const email = `pedido-${randomUUID()}@exemplo.test`;
  await db.client.waitlistEntry.create({ data: { email, createdAt: at(-1) } });
  expect(await run(0)).toBe(true);
  expect(sent[0]?.text).toContain('Pedidos de acesso novos no site: 1');
  expect(sent[0]?.text).not.toContain(email);
});
