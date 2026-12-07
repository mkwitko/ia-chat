import { randomUUID } from 'node:crypto';
import { AgendaToolName, whenLabel } from '@app/agent';
import type { ChannelSend } from '@app/channels';
import { AppointmentCreator, bookAppointment, TurnState, type Db } from '@app/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { decideWithAction, ACTION_NOT_SENT } from './draft-action.ts';
import { DraftAction } from './outbound.ts';
import {
  createTenant,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-84: approving a draft that proposes a booking books it (guarded) and only then sends.

const sentTexts: string[] = [];
const send: ChannelSend = (_tx, { text }) => {
  sentTexts.push(text);
  return Promise.resolve({ providerMessageId: `wamid.out.${randomUUID()}` });
};

// A Monday 09:00 in Sao Paulo two to three weeks ahead: inside the booking horizon.
const DAY_MS = 86_400_000;
const MONDAY = 1;
const WEEK = 7;
const ahead = new Date(Date.now() + 2 * WEEK * DAY_MS);
ahead.setUTCDate(ahead.getUTCDate() + ((MONDAY - ahead.getUTCDay() + WEEK) % WEEK));
ahead.setUTCHours(12, 0, 0, 0);
const STARTS_AT = ahead.toISOString();
const WHEN = whenLabel(ahead, 'America/Sao_Paulo');
const DRAFT_TEXT = 'Perfeito, já vou confirmar segunda às 9h.';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let ctx: TestContext;
let cookie: string;
let tenantId: string;
let serviceId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { send });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  serviceId = await ctx.db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    return service.id;
  });
});
afterAll(() => ctx.app.close());
beforeEach(() => {
  sentTexts.length = 0;
});

async function proposingDraft(conversationId: string, startsAt = STARTS_AT) {
  return ctx.db.withTenant(tenantId, async (tx) => {
    const turn = await tx.turn.create({
      data: {
        tenantId,
        conversationId,
        version: 0,
        state: TurnState.draft,
        draftText: DRAFT_TEXT,
        proposal: {
          action: AgendaToolName.book,
          serviceId,
          startsAt,
          service: 'Sessão',
          when: WHEN,
        },
      },
    });
    return turn.id;
  });
}

const approve = (id: string, turnId: string) =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/conversations/${id}/draft`,
    payload: { action: 'approve', turnId },
    headers: { cookie },
  });
const booked = (conversationId: string) =>
  ctx.db.withTenant(tenantId, async (tx) => {
    const { contactId } = await tx.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    return tx.appointment.count({ where: { contactId } });
  });

describe('approving a draft with a proposal (H-84)', () => {
  it('shows the action on the card, books it and sends the draft and the confirmation', async () => {
    const id = await newConversation(ctx, tenantId);
    const turnId = await proposingDraft(id);
    const detail = await ctx.app.inject({
      method: 'GET',
      url: `/api/conversations/${id}`,
      headers: { cookie },
    });
    expect(detail.json()).toMatchObject({
      draft: { turnId, action: `agendar Sessão, ${WHEN}` },
    });
    expect((await approve(id, turnId)).statusCode).toBe(200);
    expect(await booked(id)).toBe(1);
    expect(sentTexts).toEqual([DRAFT_TEXT, `Agendado: Sessão, ${WHEN}.`]);
  });

  it('a slot taken meanwhile sends nothing and says why', async () => {
    const id = await newConversation(ctx, tenantId);
    const turnId = await proposingDraft(id);
    const other = await newConversation(ctx, tenantId);
    const { contactId } = await ctx.db.withTenant(tenantId, (tx) =>
      tx.conversation.findUniqueOrThrow({ where: { id: other } }),
    );
    await bookAppointment(ctx.db, {
      tenantId,
      contactId,
      serviceId,
      startsAt: new Date(STARTS_AT),
      key: `painel:${randomUUID()}`,
      createdBy: AppointmentCreator.human,
      now: new Date(),
    });
    const response = await approve(id, turnId);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'slot_taken' });
    expect(sentTexts).toEqual([]);
    expect(await booked(id)).toBe(0);
  });
  it('says so when the action committed but a patient message made the draft stale', async () => {
    const id = await newConversation(ctx, tenantId);
    const turnId = await proposingDraft(id, new Date(ahead.getTime() + 3_600_000).toISOString());
    // A patient message arrives right after the booking commits, before the draft goes out.
    let bumped = false;
    const racing: Db = {
      client: ctx.db.client,
      async withTenant(tenant, fn) {
        const result = await ctx.db.withTenant(tenant, fn);
        if (!bumped && (await booked(id)) === 1) {
          bumped = true;
          await ctx.db.withTenant(tenantId, (tx) =>
            tx.conversation.update({ where: { id }, data: { turnVersion: { increment: 1 } } }),
          );
        }
        return result;
      },
    };
    const outcome = await decideWithAction({
      db: racing,
      tenantId,
      calendar: () => Promise.resolve(undefined),
      decision: {
        who: { tenantId, userId: randomUUID(), conversationId: id },
        action: DraftAction.approve,
        turnId,
        send,
      },
    });
    expect(outcome).toEqual({ failed: ACTION_NOT_SENT });
    expect(await booked(id)).toBe(1);
    expect(sentTexts).toEqual([]);
  });
});
