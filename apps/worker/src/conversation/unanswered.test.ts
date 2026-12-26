import { randomUUID } from 'node:crypto';
import { createDb, TurnState } from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HANDOFF_NOTICE } from './handoff.ts';
import type { TurnRequest } from './schedule.ts';
import { DeliveryMode, runTurn, TurnOutcome, type TurnDeps } from './turn.ts';
import { sweepUnanswered } from './unanswered.ts';

// H-245: a patient still waiting gets a new turn, then the professional.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const MINUTE = 60_000;
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE);
let tenantId = '';
let conversationId = '';
let sent: string[] = [];
let asked: TurnRequest[] = [];

const turn: TurnDeps = {
  respond: () =>
    Promise.resolve({
      text: 'oi',
      model: 'fake',
      costMicroUsd: 0n,
      mode: DeliveryMode.send,
      handoff: false,
    }),
  send: (_tx, { text }) => {
    sent.push(text);
    return Promise.resolve({ providerMessageId: `wamid.${randomUUID()}` });
  },
  clock: { now: () => Date.now(), sleep: () => Promise.resolve(), after: () => () => undefined },
};
const sweep = () =>
  sweepUnanswered({
    db,
    alert: vi.fn(),
    turn,
    schedule: (_tenant, request) => {
      asked.push(request);
      return Promise.resolve();
    },
    onlyTenantId: tenantId,
  });
const addTurn = (state: TurnState, startedAt: Date) =>
  db.withTenant(tenantId, (tx) =>
    tx.turn.create({ data: { tenantId, conversationId, version: 0, state, startedAt } }),
  );
const waitingSince = (pendingSince: Date | null) =>
  db.withTenant(tenantId, (tx) =>
    tx.conversation.update({ where: { id: conversationId }, data: { pendingSince } }),
  );

beforeEach(async () => {
  sent = [];
  asked = [];
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Sem resposta (fictício)',
      slug: `sr-${randomUUID()}`,
      status: 'active',
      autonomy: 'auto',
    },
  });
  tenantId = tenant.id;
  conversationId = await db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const { id } = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id, pendingSince: ago(3) },
    });
    return id;
  });
});

describe('sweepUnanswered (H-245)', () => {
  it('asks for a new turn when the message was stored and no turn ever ran', async () => {
    expect(await sweep()).toEqual({ retried: 1, handedOff: 0 });
    expect(asked).toEqual([{ conversationId, version: 0, delayMs: 0 }]);
  });

  it.each([
    ['answered', null],
    ['just written', ago(1)],
    ['too old', ago(60 * 7)],
  ])('leaves alone a conversation %s', async (_name, since) => {
    await waitingSince(since);
    expect(await sweep()).toEqual({ retried: 0, handedOff: 0 });
  });

  it('waits for a running turn and for a draft', async () => {
    const running = await addTurn(TurnState.running, new Date());
    expect((await sweep()).retried).toBe(0);
    await db.withTenant(tenantId, (tx) =>
      tx.turn.update({ where: { id: running.id }, data: { state: TurnState.draft } }),
    );
    expect((await sweep()).retried).toBe(0);
  });

  it('hands off with the notice after three failures, once', async () => {
    for (const minutes of [2.9, 2.5, 2]) await addTurn(TurnState.failed, ago(minutes));
    expect(await sweep()).toEqual({ retried: 0, handedOff: 1 });
    expect(sent).toEqual([HANDOFF_NOTICE]);
    expect(await sweep()).toEqual({ retried: 0, handedOff: 0 });
  });

  it('two jobs for the same version run one turn', async () => {
    await addTurn(TurnState.running, new Date());
    expect(await runTurn(db, { tenantId, conversationId, version: 0 }, turn)).toBe(
      TurnOutcome.stale,
    );
    expect(sent).toEqual([]);
  });
});
