import { randomUUID } from 'node:crypto';
import { RiskReason } from '@app/core';
import { AppointmentStatus } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// JOR-06 (H-132): Início lists unconfirmed bookings worth a phone call, with the reasons; it only
// reads: the appointment keeps its status.

const HOUR = 3_600_000;
let ctx: TestContext;
let owner: string;
let tenantId: string;
const ids: Record<string, string> = {};

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  const now = Date.now();
  await ctx.db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 15_000 },
    });
    const book = async (key: string, status: AppointmentStatus, hours: number) => {
      const contact = await tx.contact.create({
        data: { tenantId, bsuid: `BR.${randomUUID()}`, name: `Paciente ${key}` },
      });
      const startsAt = new Date(now + hours * HOUR);
      const row = await tx.appointment.create({
        data: {
          tenantId,
          professionalId: professional.id,
          serviceId: service.id,
          contactId: contact.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR),
          status,
        },
      });
      ids[key] = row.id;
    };
    await book('first', AppointmentStatus.scheduled, 20);
    await book('confirmed', AppointmentStatus.confirmed, 22);
  });
});
afterAll(() => ctx.app.close());

describe('Início › Vale confirmar por telefone', () => {
  it('lists a first visit with its reason, leaves the confirmed one out, changes nothing', async () => {
    const response = await ctx.app.inject({
      method: 'GET',
      url: '/api/home',
      headers: { cookie: owner },
    });
    const body = response.json<{ confirmByPhone: { id: string; reasons: string[] }[] }>();
    expect(body.confirmByPhone.map(({ id, reasons }) => [id, reasons])).toEqual([
      [ids.first, [RiskReason.firstVisit]],
    ]);
    const statuses = await ctx.db.withTenant(tenantId, async (tx) =>
      (await tx.appointment.findMany({ orderBy: { id: 'asc' } })).map((one) => one.status),
    );
    expect(statuses).toEqual([AppointmentStatus.scheduled, AppointmentStatus.confirmed]);
  });
});
