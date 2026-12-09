import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// JOR-07 (H-134): "Poderia melhorar" is an item on Início, private to the account, until someone
// closes it. Only the score: no text. Fictitious data.

let ctx: TestContext;
let owner: string;
let other: string;
let tenantId: string;
let responseId = '';

const call = (method: 'GET' | 'POST', url: string, cookie = owner) =>
  ctx.app.inject({ method, url, headers: { cookie } });
interface Home {
  attention: { unhappy: { id: string; patientName: string | null }[] };
}
const unhappy = async (cookie = owner) =>
  (await call('GET', '/api/home', cookie)).json<Home>().attention.unhappy;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  other = await signUpVerified(ctx);
  await createTenant(ctx, other);
  responseId = await ctx.db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Carla Fictícia' },
    });
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. X' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 10_000 },
    });
    const ids = { tenantId, contactId: contact.id };
    const visit = (hoursAgo: number) => {
      const startsAt = new Date(Date.now() - hoursAgo * 3_600_000);
      return tx.appointment.create({
        data: {
          ...ids,
          professionalId: professional.id,
          serviceId: service.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 3_600_000),
          status: 'completed',
        },
      });
    };
    const poor = await visit(5);
    const great = await visit(30);
    await tx.satisfactionResponse.create({ data: { ...ids, appointmentId: great.id, score: 3 } });
    const row = await tx.satisfactionResponse.create({
      data: { ...ids, appointmentId: poor.id, score: 1 },
    });
    return row.id;
  });
});
afterAll(() => ctx.app.close());

describe('unhappy visits on Início (H-134)', () => {
  it('lists only "Poderia melhorar", with the client, and only to the same account', async () => {
    expect(await unhappy()).toEqual([
      expect.objectContaining({ id: responseId, patientName: 'Carla Fictícia' }),
    ]);
    expect(await unhappy(other)).toEqual([]);
  });

  it('another account cannot close it; the owner closes it and it leaves Início', async () => {
    const url = `/api/home/unhappy/${responseId}/seen`;
    expect((await call('POST', url, other)).statusCode).toBe(404);
    expect((await call('POST', url)).statusCode).toBe(200);
    expect(await unhappy()).toEqual([]);
  });
});
