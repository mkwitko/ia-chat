import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AgendaError,
  bookAppointment,
  cancelAppointment,
  createDb,
  rescheduleAppointment,
  type BookRequest,
} from '../index.ts';
import { AppointmentCreator } from '../../generated/prisma/enums.ts';

// H-122 (external review, 08/12/2026): the side effect is guarded in the database, not in the
// reply text. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const MONDAY_10 = new Date('2027-01-04T13:00:00Z');
/** Sunday 13:00 in Sao Paulo: Monday 9h is 20 hours away. */
const SUNDAY = new Date('2027-01-03T16:00:00Z');
const NOTICE_TWO_HOURS = 120;
const POLICY = 'Cancelamentos da manhã até a noite anterior.';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let tenantId = '';
let serviceId = '';
let contactId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Revisão H-122 (fictício)',
      slug: `h122-${randomUUID()}`,
      cancelNoticeMinutes: NOTICE_TWO_HOURS,
    },
  });
  tenantId = tenant.id;
  ({ serviceId, contactId } = await db.withTenant(tenantId, async (tx) => {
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
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    return { serviceId: service.id, contactId: contact.id };
  }));
});

const request = (): BookRequest => ({
  tenantId,
  contactId,
  serviceId,
  startsAt: MONDAY_9,
  key: randomUUID(),
  createdBy: AppointmentCreator.ai,
  now: NOW,
});

async function booked(): Promise<string> {
  const result = await bookAppointment(db, request());
  if (!result.ok) throw new Error(result.error);
  return result.value.id;
}

describe('a written cancellation policy within 24 hours (review item 9)', () => {
  const setPolicy = () =>
    db.client.tenant.update({
      where: { id: tenantId },
      data: { businessProfile: { cancellationPolicy: POLICY } },
    });
  const cancel = (id: string) =>
    cancelAppointment(db, {
      tenantId,
      contactId,
      appointmentId: id,
      now: SUNDAY,
      createdBy: AppointmentCreator.ai,
    });

  it('the assistant does not cancel; the professional decides', async () => {
    const id = await booked();
    await setPolicy();
    expect(await cancel(id)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
    const moved = await rescheduleAppointment(db, {
      ...request(),
      appointmentId: id,
      startsAt: MONDAY_10,
      now: SUNDAY,
    });
    expect(moved).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
  });

  it("a service's own policy counts too", async () => {
    const id = await booked();
    await db.withTenant(tenantId, (tx) =>
      tx.service.update({ where: { id: serviceId }, data: { cancellationPolicy: POLICY } }),
    );
    expect(await cancel(id)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
  });

  it('without a written policy, only the minimum notice counts', async () => {
    const id = await booked();
    expect((await cancel(id)).ok).toBe(true);
  });
});
