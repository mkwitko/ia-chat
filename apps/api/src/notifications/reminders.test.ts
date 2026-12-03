import { DEFAULT_REMINDER_OFFSETS_MINUTES } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// RF-47: the reminders before each appointment (0 to 3, 30 min to 7 days, none twice).

const PATH = '/api/notifications/reminders';
const WEEK = 10_080;
const HOUR = 60;

interface View {
  offsetsMinutes: number[];
  preview: { confirmation: string; first: string; near: string };
}

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const call = (method: 'GET' | 'PUT', payload?: object, cookie = owner) =>
  ctx.app.inject({ method, url: PATH, headers: { cookie }, ...(payload ? { payload } : {}) });

describe('reminder settings', () => {
  it('starts with 24 h and 2 h and shows the texts the patient reads', async () => {
    const view = (await call('GET')).json<View>();
    expect(view.offsetsMinutes).toEqual(DEFAULT_REMINDER_OFFSETS_MINUTES);
    expect(view.preview.confirmation).toContain('Agendamento confirmado');
    expect(view.preview.first).toContain('Responda CONFIRMAR');
    expect(view.preview.near).toContain('Seu horário está chegando');
  });

  it('saves earliest first with audit and refuses what is out of range', async () => {
    const saved = await call('PUT', { offsetsMinutes: [HOUR, WEEK] });
    expect(saved.statusCode).toBe(200);
    expect(saved.json<View>().offsetsMinutes).toEqual([WEEK, HOUR]);
    const row = await ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    expect(row.reminderOffsetsMinutes).toEqual([WEEK, HOUR]);
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'reminders' } }),
    );
    expect(audits).toHaveLength(1);
    expect((await call('PUT', { offsetsMinutes: [HOUR, HOUR] })).statusCode).toBe(400);
    expect((await call('PUT', { offsetsMinutes: [10] })).statusCode).toBe(400);
    expect((await call('PUT', { offsetsMinutes: [60, 120, 180, 240] })).statusCode).toBe(400);
  });

  it('can turn every reminder off', async () => {
    expect((await call('PUT', { offsetsMinutes: [] })).json<View>().offsetsMinutes).toEqual([]);
  });

  it('lets the receptionist read but not change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await call('GET', undefined, receptionist)).statusCode).toBe(200);
    expect((await call('PUT', { offsetsMinutes: [] }, receptionist)).statusCode).toBe(403);
  });
});
