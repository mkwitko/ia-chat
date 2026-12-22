import { randomUUID } from 'node:crypto';
import { AppointmentStatus, ChatRescheduleOutcome, moveFromChat } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-227: "Desfazer" on a move the professional's chat made puts the old time back. Fictitious data.

const DAY_MS = 86_400_000;
const DAYS_AHEAD = 3;
const day = new Date(Date.now() + DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10);
const at = (time: string) => new Date(`${day}T${time}:00-03:00`);
const HOUR_MS = 3_600_000;

let ctx: TestContext;
let owner: string;
let tenantId: string;
let ids: { conversationId: string; contactId: string; professionalId: string; serviceId: string };

async function seed(tenant: string) {
  return ctx.db.withTenant(tenant, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.create({
      data: { tenantId: tenant, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({
      data: { tenantId: tenant, name: 'Júlia Teste', bsuid: `BR.${randomUUID()}` },
    });
    const channel = await tx.channel.create({ data: { tenantId: tenant, kind: 'cloud_api' } });
    const conversation = await tx.conversation.create({
      data: { tenantId: tenant, channelId: channel.id, contactId: contact.id },
    });
    return {
      conversationId: conversation.id,
      contactId: contact.id,
      professionalId: professional.id,
      serviceId: service.id,
    };
  });
}

const book = (startsAt: Date, contactId = ids.contactId) =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: ids.professionalId,
        serviceId: ids.serviceId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
      },
    }),
  );

/** Books at `from`, then the chat moves it to `to`; returns the row id. */
async function chatMove(from: string, to: string): Promise<string> {
  const booked = await book(at(from));
  const move = { ...ids, appointmentId: booked.id, startsAt: at(to), now: new Date() };
  expect(await moveFromChat(ctx.db, { tenantId, ...move })).toBe(ChatRescheduleOutcome.moved);
  const row = await ctx.db.withTenant(tenantId, (tx) =>
    tx.chatReschedule.findFirstOrThrow({ where: { fromAppointmentId: booked.id } }),
  );
  return row.id;
}

const undo = (id: string, cookie = owner) =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/agenda/chat-reschedules/${id}/undo`,
    headers: { cookie },
    payload: {},
  });
const live = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.appointment.findMany({
      where: { contactId: ids.contactId, status: AppointmentStatus.scheduled },
      orderBy: { startsAt: 'asc' },
    }),
  );

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  ids = await seed(tenantId);
});
afterAll(() => ctx.app.close());

describe('undo of a chat reschedule (H-227)', () => {
  it('moves it back once; the conversation shows it undone', async () => {
    const id = await chatMove('09:20', '09:00');
    expect((await undo(id)).statusCode).toBe(200);
    expect((await live()).map((one) => one.startsAt)).toEqual([at('09:20')]);
    expect((await undo(id)).statusCode).toBe(404);
    const detail = await ctx.app.inject({
      method: 'GET',
      url: `/api/conversations/${ids.conversationId}`,
      headers: { cookie: owner },
    });
    expect(detail.json<{ reschedules: unknown[] }>().reschedules).toMatchObject([
      { id, outcome: ChatRescheduleOutcome.undone, undoable: false },
    ]);
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.appointment.updateMany({ data: { status: AppointmentStatus.cancelled } }),
    );
  });

  it('409 when the old time was taken meanwhile; nothing changes', async () => {
    const id = await chatMove('14:00', '15:00');
    const other = await ctx.db.withTenant(tenantId, (tx) =>
      tx.contact.create({ data: { tenantId, name: 'Outro Teste', bsuid: `BR.${randomUUID()}` } }),
    );
    await book(at('14:00'), other.id);
    expect((await undo(id)).statusCode).toBe(409);
    expect((await live()).map((one) => one.startsAt)).toEqual([at('15:00')]);
  });

  it('another tenant cannot undo it', async () => {
    const id = await chatMove('17:00', '18:00');
    const other = await signUpVerified(ctx);
    await createTenant(ctx, other);
    expect((await undo(id, other)).statusCode).toBe(404);
  });
});
