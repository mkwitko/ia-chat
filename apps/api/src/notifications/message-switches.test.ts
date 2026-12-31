import { NOTICE_GROUPS, NoticeGroup } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-290: on and off of the confirmation and the reminders.

const PATH = '/api/notifications/message-switches';
const REMINDERS = '/api/notifications/reminders';
const DAY = 1_440;

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const put = (url: string, payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'PUT', url, headers: { cookie }, payload });
const read = async () =>
  (await ctx.app.inject({ method: 'GET', url: PATH, headers: { cookie: owner } })).json<object>();

describe('message switches', () => {
  it('starts on and turns each one off alone, keeping the times', async () => {
    expect(await read()).toEqual({ confirmation: true, reminders: true, notices: NOTICE_GROUPS });
    await put(REMINDERS, { offsetsMinutes: [DAY] });
    const saved = await put(PATH, { reminders: false });
    expect(saved.json()).toMatchObject({ confirmation: true, reminders: false });
    const row = await ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    expect(row.reminderOffsetsMinutes).toEqual([DAY]);
  });

  it('choosing a time turns the reminders on; on without a time brings the default ones', async () => {
    await put(REMINDERS, { offsetsMinutes: [DAY] });
    expect(await read()).toMatchObject({ reminders: true });
    await put(REMINDERS, { offsetsMinutes: [] });
    expect(await read()).toMatchObject({ reminders: false });
    await put(PATH, { reminders: true });
    expect(await read()).toMatchObject({ reminders: true });
  });

  it('keeps only the chosen notices to the professional on (H-303)', async () => {
    const saved = await put(PATH, { notices: [NoticeGroup.doorAgain] });
    expect(saved.json()).toMatchObject({ confirmation: true, notices: [NoticeGroup.doorAgain] });
    const row = await ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    expect(row.mutedNotices).not.toContain(NoticeGroup.doorAgain);
    expect(row.mutedNotices).toHaveLength(NOTICE_GROUPS.length - 1);
    expect((await put(PATH, { notices: ['urgency'] })).statusCode).toBe(400);
  });

  it('refuses an empty body and who may not change settings', async () => {
    expect((await put(PATH, {})).statusCode).toBe(400);
    const role = Role.receptionist;
    const receptionist = await joinAs(ctx, { ownerCookie: owner, tenantId, role });
    expect((await put(PATH, { confirmation: false }, receptionist)).statusCode).toBe(403);
  });
});
