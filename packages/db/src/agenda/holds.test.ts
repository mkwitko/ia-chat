import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AgendaError,
  bookAppointment,
  cancelAppointment,
  claimSlotOffer,
  createDb,
  joinWaitlist,
  OFFER_TTL_MINUTES,
  slotsIn,
  type BookRequest,
} from '../index.ts';
import {
  AppointmentCreator,
  AppointmentStatus,
  DayPeriod,
  SlotOfferState,
} from '../../generated/prisma/enums.ts';

// JOR-05 (H-131): an open offer holds its slot for 30 min against every other booking
// (assistant, link, panel); the panel may go on after a warning; the offer's period and weekday
// filter who gets it; the database never lets an offer and another contact's booking coexist.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 8 });
afterAll(() => db.client.$disconnect());

// Fri 2027-01-01 09:00 in Sao Paulo; Mondays 09:00-12:00 are open (hourly slots).
const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const WEEK_START = new Date('2027-01-03T03:00:00Z');
const WEEK_END = new Date('2027-01-10T03:00:00Z');
const AFTER_TTL = new Date(NOW.getTime() + (OFFER_TTL_MINUTES + 1) * 60_000);
const TUESDAY = 2;
const RACES = 8;
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let tenantId = '';
let serviceId = '';
let professionalId = '';
let contacts: string[] = [];

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Reserva (fictício)', slug: `hold-${randomUUID()}` },
  });
  tenantId = tenant.id;
  ({ serviceId, professionalId, contacts } = await db.withTenant(tenantId, async (tx) => {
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
    const made = await Promise.all(
      [1, 2, 3, 4].map(() =>
        tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } }),
      ),
    );
    return {
      serviceId: service.id,
      professionalId: professional.id,
      contacts: made.map((contact) => contact.id),
    };
  }));
});

const contact = (index: number) => contacts[index] ?? '';
const booking = (index: number, extra: Partial<BookRequest> = {}): BookRequest => ({
  tenantId,
  contactId: contact(index),
  serviceId,
  startsAt: MONDAY_9,
  key: randomUUID(),
  createdBy: AppointmentCreator.ai,
  now: NOW,
  ...extra,
});
const join = (index: number, terms: { periods?: DayPeriod[]; weekdays?: number[] } = {}) =>
  joinWaitlist(db, {
    tenantId,
    contactId: contact(index),
    serviceId,
    windowStart: WEEK_START,
    windowEnd: WEEK_END,
    ...terms,
  });
const inTenant = <T>(work: Parameters<typeof db.withTenant<T>>[1]) => db.withTenant(tenantId, work);
const claim = (now = NOW) => inTenant((tx) => claimSlotOffer(tx, { startsAt: MONDAY_9, now }));

/** Contact 0 books Monday 9:00 and cancels it: the slot is freed. */
async function freeMonday9() {
  const booked = await bookAppointment(db, booking(0));
  if (!booked.ok) throw new Error(booked.error);
  await cancelAppointment(db, {
    tenantId,
    contactId: contact(0),
    appointmentId: booked.value.id,
    now: NOW,
  });
}

const mondaySlots = (forContactId: string) =>
  inTenant((tx) =>
    slotsIn(tx, {
      professionalId,
      timezone: 'America/Sao_Paulo',
      durationMinutes: 60,
      from: WEEK_START,
      to: WEEK_END,
      now: NOW,
      forContactId,
    }),
  );
const starts = (slots: { start: Date }[]) => slots.map((slot) => slot.start.getTime());

describe('an open offer holds the slot (H-131)', () => {
  beforeEach(async () => {
    await join(1);
    await freeMonday9();
    expect((await claim())?.contactId).toBe(contact(1));
  });

  it('the assistant and the link do not book it for another contact', async () => {
    expect(await bookAppointment(db, booking(2))).toEqual({
      ok: false,
      error: AgendaError.slotTaken,
    });
    const link = await bookAppointment(db, booking(2, { createdBy: AppointmentCreator.link }));
    expect(link.ok).toBe(false);
  });

  it('the holder books it', async () => {
    expect((await bookAppointment(db, booking(1))).ok).toBe(true);
  });

  it('the panel is warned, and may go on', async () => {
    const human = { createdBy: AppointmentCreator.human };
    expect(await bookAppointment(db, booking(2, human))).toEqual({
      ok: false,
      error: AgendaError.slotHeld,
    });
    expect((await bookAppointment(db, booking(2, { ...human, overrideHold: true }))).ok).toBe(true);
  });

  it('availability hides it from everyone but the holder', async () => {
    expect(starts(await mondaySlots(contact(2)))).not.toContain(MONDAY_9.getTime());
    expect(starts(await mondaySlots(contact(1)))).toContain(MONDAY_9.getTime());
  });

  it('once the offer expires the slot is free again', async () => {
    expect((await bookAppointment(db, booking(2, { now: AFTER_TTL }))).ok).toBe(true);
    const offer = await inTenant((tx) => tx.slotOffer.findFirstOrThrow());
    expect(offer.state).toBe(SlotOfferState.expired);
  });

  it('the database refuses another contact even past the app checks', async () => {
    const write = inTenant((tx) =>
      tx.appointment.create({
        data: {
          tenantId,
          professionalId,
          contactId: contact(2),
          serviceId,
          startsAt: MONDAY_9,
          endsAt: new Date(MONDAY_9.getTime() + 3_600_000),
          createdBy: AppointmentCreator.ai,
        },
      }),
    );
    await expect(write).rejects.toThrow(/slot_held_by_offer/);
  });
});

describe('period and weekday filter the offer, first come first', () => {
  it('skips an earlier entry that does not accept the slot', async () => {
    await join(1, { periods: [DayPeriod.afternoon] });
    await join(2, { weekdays: [TUESDAY] });
    await join(3, { periods: [DayPeriod.morning], weekdays: [1] });
    await freeMonday9();
    expect((await claim())?.contactId).toBe(contact(3));
  });
});

describe('never two reservations of one slot', () => {
  it('an offer and a booking by another contact racing: at most one wins', async () => {
    for (let round = 0; round < RACES; round += 1) {
      await inTenant((tx) => tx.slotOffer.deleteMany());
      await inTenant((tx) => tx.slotWaitlistEntry.deleteMany());
      await inTenant((tx) =>
        tx.appointment.updateMany({ data: { status: AppointmentStatus.cancelled } }),
      );
      await join(1);
      const [offer, booked] = await Promise.all([
        claim().catch(() => null),
        bookAppointment(db, booking(2)),
      ]);
      const open = await inTenant((tx) =>
        tx.slotOffer.count({ where: { state: SlotOfferState.open } }),
      );
      expect(open > 0 && booked.ok).toBe(false);
      expect(Boolean(offer) || booked.ok).toBe(true);
    }
  });
});
