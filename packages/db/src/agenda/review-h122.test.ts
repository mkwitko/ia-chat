import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AgendaError,
  bookAppointment,
  cancelAppointment,
  createDb,
  listUpcoming,
  rescheduleAppointment,
  type BookRequest,
} from '../index.ts';
import { LateMove } from '@app/core';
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

  it('moving a visit may have its own, shorter notice (H-292)', async () => {
    const id = await booked();
    const own = { cancellationPolicy: POLICY, rescheduleNoticeMinutes: NOTICE_TWO_HOURS };
    await db.client.tenant.update({ where: { id: tenantId }, data: { businessProfile: own } });
    const [seen] = await listUpcoming(db, { tenantId, contactId, now: SUNDAY });
    expect(seen?.moveUntil).toEqual(new Date(MONDAY_9.getTime() - NOTICE_TWO_HOURS * 60_000));
    expect(await cancel(id)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
    const move = { ...request(), appointmentId: id, startsAt: MONDAY_10 };
    // Old bookings only: this one was made more than 30 minutes ago (H-268).
    await db.withTenant(tenantId, (tx) =>
      tx.appointment.update({ where: { id }, data: { createdAt: NOW } }),
    );
    const late = new Date(MONDAY_9.getTime() - 60 * 60_000);
    expect(await rescheduleAppointment(db, { ...move, now: late })).toEqual({
      ok: false,
      error: AgendaError.tooLateToCancel,
    });
    expect((await rescheduleAppointment(db, { ...move, now: SUNDAY })).ok).toBe(true);
  });

  describe('a move asked for after its notice (H-301)', () => {
    /** Monday 8:00: one hour before the visit, past the two hours of notice. */
    const LATE = new Date('2027-01-04T11:00:00Z');
    const MONDAY_11 = new Date('2027-01-04T14:00:00Z');
    const NEXT_MONDAY = new Date('2027-01-11T12:00:00Z');
    const late = async (lateMove?: LateMove) => {
      const id = await booked();
      const own = { rescheduleNoticeMinutes: NOTICE_TWO_HOURS, lateMove };
      await db.client.tenant.update({ where: { id: tenantId }, data: { businessProfile: own } });
      await db.withTenant(tenantId, (tx) =>
        tx.availabilityRule.updateMany({ data: { minNoticeMinutes: 0 } }),
      );
      await db.withTenant(tenantId, (tx) =>
        tx.appointment.update({ where: { id }, data: { createdAt: NOW } }),
      );
      const [seen] = await listUpcoming(db, { tenantId, contactId, now: LATE });
      const move = (startsAt: Date) =>
        rescheduleAppointment(db, { ...request(), appointmentId: id, startsAt, now: LATE });
      return { seen, move };
    };

    it('goes to the professional unless the clinic says otherwise', async () => {
      const { seen, move } = await late();
      expect(seen).toMatchObject({ sameDayOnly: false });
      expect(await move(MONDAY_11)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
    });

    it('same day: another time that day, never another day, and no late cancel after it', async () => {
      const { seen, move } = await late(LateMove.sameDay);
      expect(seen).toMatchObject({ sameDayOnly: true, moveUntil: MONDAY_9 });
      expect(await move(NEXT_MONDAY)).toEqual({ ok: false, error: AgendaError.sameDayOnly });
      const moved = await move(MONDAY_10);
      if (!moved.ok) throw new Error(moved.error);
      const appointmentId = moved.value.id;
      await db.withTenant(tenantId, (tx) =>
        tx.appointment.update({ where: { id: appointmentId }, data: { createdAt: LATE } }),
      );
      // One minute later: inside the 30 minutes a new booking has to be undone.
      const now = new Date(LATE.getTime() + 60_000);
      const cancelled = { tenantId, contactId, appointmentId, now };
      expect(await cancelAppointment(db, cancelled)).toEqual({
        ok: false,
        error: AgendaError.tooLateToCancel,
      });
    });

    it('any day: next week too', async () => {
      const { seen, move } = await late(LateMove.anyDay);
      expect(seen).toMatchObject({ sameDayOnly: false, moveUntil: MONDAY_9 });
      expect((await move(NEXT_MONDAY)).ok).toBe(true);
    });
  });

  it("a service's own policy counts too", async () => {
    const id = await booked();
    await db.withTenant(tenantId, (tx) =>
      tx.service.update({ where: { id: serviceId }, data: { cancellationPolicy: POLICY } }),
    );
    expect(await cancel(id)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
  });

  describe('30 minutes to undo a booking just made (H-268)', () => {
    const MINUTE_MS = 60_000;
    /** The row's own clock: booked this many minutes before SUNDAY. */
    const bookedMinutesAgo = async (minutes: number, createdBy: AppointmentCreator) => {
      const id = await booked();
      await setPolicy();
      const createdAt = new Date(SUNDAY.getTime() - minutes * MINUTE_MS);
      await db.withTenant(tenantId, (tx) =>
        tx.appointment.update({ where: { id }, data: { createdAt, createdBy } }),
      );
      return id;
    };

    it('the client who just booked cancels alone', async () => {
      const id = await bookedMinutesAgo(29, AppointmentCreator.ai);
      const [seen] = await listUpcoming(db, { tenantId, contactId, now: SUNDAY });
      expect(seen?.cancelUntil).toEqual(new Date(SUNDAY.getTime() + MINUTE_MS));
      expect((await cancel(id)).ok).toBe(true);
    });

    it('after 30 minutes the professional decides', async () => {
      const id = await bookedMinutesAgo(31, AppointmentCreator.link);
      expect(await cancel(id)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
    });

    it('what the professional booked has no grace', async () => {
      const id = await bookedMinutesAgo(1, AppointmentCreator.human);
      expect(await cancel(id)).toEqual({ ok: false, error: AgendaError.tooLateToCancel });
    });
  });

  it('without a written policy, only the minimum notice counts', async () => {
    const id = await booked();
    expect((await cancel(id)).ok).toBe(true);
  });
});
