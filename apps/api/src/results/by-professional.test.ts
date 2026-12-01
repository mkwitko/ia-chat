import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppointmentStatus } from '@app/db';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';
import { Period } from '../period.ts';
import { readResults } from './results-view.ts';

// Clínica: "Relatório por profissional". Resultados splits bookings and attendance by who serves,
// only when there is more than one professional.

const NOW = new Date('2027-01-20T15:00:00Z');
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
let ctx: TestContext;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  tenantId = await createTenant(ctx, await signUpVerified(ctx));
});
afterAll(() => ctx.app.close());

const read = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    readResults(tx, { tenantId, period: Period.month, now: NOW }),
  );

async function book(
  professionalId: string,
  { day, status }: { day: number; status: AppointmentStatus },
) {
  await ctx.db.withTenant(tenantId, async (tx) => {
    const service = await tx.service.findFirstOrThrow();
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const startsAt = new Date(Date.UTC(2027, 0, day, 13));
    await tx.appointment.create({
      data: {
        tenantId,
        professionalId,
        contactId: contact.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        createdAt: new Date(startsAt.getTime() - DAY_MS),
        status,
      },
    });
  });
}

describe('results by professional', () => {
  it('stays empty with one professional', async () => {
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.service.create({ data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 1 } }),
    );
    expect((await read()).byProfessional).toEqual([]);
  });

  it('counts bookings, attended and no-shows of each professional, oldest first', async () => {
    const [first, second] = await ctx.db.withTenant(tenantId, async (tx) => [
      await tx.professional.findFirstOrThrow({ orderBy: { createdAt: 'asc' } }),
      await tx.professional.create({ data: { tenantId, name: 'Dr. Segundo (fictício)' } }),
    ]);
    await book(first.id, { day: 5, status: AppointmentStatus.completed });
    await book(first.id, { day: 6, status: AppointmentStatus.no_show });
    await book(second.id, { day: 7, status: AppointmentStatus.completed });
    await book(second.id, { day: 8, status: AppointmentStatus.completed });
    await book(second.id, { day: 9, status: AppointmentStatus.cancelled });
    expect((await read()).byProfessional).toEqual([
      { id: first.id, name: first.name, booked: 2, attended: 1, noShow: 1 },
      { id: second.id, name: second.name, booked: 3, attended: 2, noShow: 0 },
    ]);
  });
});
