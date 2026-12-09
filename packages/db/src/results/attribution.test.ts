import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb } from '../index.ts';
import {
  AppointmentCreator,
  AppointmentStatus,
  RecoveryReason,
  ScheduledMessageKind,
  ScheduledMessageState,
  SlotOfferState,
} from '../../generated/prisma/enums.ts';
import { valueAttribution } from './attribution.ts';

// VEN-03 (H-161): appointments from a waitlist offer, and appointments up to 14 days after a
// re-engagement message to the same contact (completed only), each counted once (waitlist first).

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const JANUARY = { start: new Date('2027-01-01T03:00:00Z'), end: new Date('2027-02-01T03:00:00Z') };
const PRICE = 18_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MESSAGE_AT = new Date('2027-01-05T12:00:00Z');
const inDays = (days: number) => new Date(MESSAGE_AT.getTime() + days * DAY);

async function setup() {
  const tenant = await db.client.tenant.create({
    data: { name: 'Atribuição (fictício)', slug: `attr-${randomUUID()}` },
  });
  const tenantId = tenant.id;
  const base = await db.withTenant(tenantId, async (tx) => ({
    professional: await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } }),
    service: await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: PRICE },
    }),
    contact: await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Paciente Fictício' },
    }),
  }));
  const { professional, service, contact } = base;
  const book = (createdAt: Date, status: AppointmentStatus = AppointmentStatus.completed) =>
    db.withTenant(tenantId, (tx) =>
      tx.appointment.create({
        data: {
          tenantId,
          professionalId: professional.id,
          contactId: contact.id,
          serviceId: service.id,
          startsAt: new Date(createdAt.getTime() + 2 * DAY),
          endsAt: new Date(createdAt.getTime() + 2 * DAY + HOUR),
          status,
          createdBy: AppointmentCreator.ai,
          createdAt,
        },
      }),
    );
  const message = (kind: ScheduledMessageKind, sendAt = MESSAGE_AT) =>
    db.withTenant(tenantId, (tx) =>
      tx.scheduledMessage.create({
        data: {
          tenantId,
          contactId: contact.id,
          kind,
          sendAt,
          state: ScheduledMessageState.sent,
          recoveryReason:
            kind === ScheduledMessageKind.recovery ? RecoveryReason.asked_price : null,
        },
      }),
    );
  const offer = (startsAt: Date, state: SlotOfferState = SlotOfferState.accepted) =>
    db.withTenant(tenantId, async (tx) => {
      const entry = await tx.slotWaitlistEntry.create({
        data: {
          tenantId,
          contactId: contact.id,
          serviceId: service.id,
          windowStart: new Date('2027-01-01T00:00:00Z'),
          windowEnd: new Date('2027-02-01T00:00:00Z'),
        },
      });
      await tx.slotOffer.create({
        data: { tenantId, entryId: entry.id, startsAt, expiresAt: startsAt, state },
      });
    });
  return { tenantId, book, message, offer };
}

const read = (tenantId: string) =>
  db.withTenant(tenantId, (tx) => valueAttribution(tx, { range: JANUARY }));

describe('valueAttribution', () => {
  it('counts an appointment from an accepted waitlist offer at the service price', async () => {
    const t = await setup();
    const appointment = await t.book(inDays(1), AppointmentStatus.scheduled);
    await t.offer(appointment.startsAt);
    expect(await read(t.tenantId)).toEqual({
      waitlist: { count: 1, valueCents: PRICE },
      returned: { count: 0, valueCents: 0 },
    });
  });

  it('ignores an offer that was not accepted', async () => {
    const t = await setup();
    const appointment = await t.book(inDays(1));
    await t.offer(appointment.startsAt, SlotOfferState.expired);
    expect((await read(t.tenantId)).waitlist.count).toBe(0);
  });

  it('counts a completed visit booked within 14 days after a re-engagement message', async () => {
    const t = await setup();
    await t.message(ScheduledMessageKind.lead_follow_up);
    await t.book(inDays(14));
    await t.book(inDays(3), AppointmentStatus.no_show);
    await t.book(inDays(4), AppointmentStatus.scheduled);
    await t.book(inDays(15));
    await t.book(inDays(-1));
    expect((await read(t.tenantId)).returned).toEqual({ count: 1, valueCents: PRICE });
  });

  it('accepts recovery and return_alert, but not other message kinds', async () => {
    const t = await setup();
    await t.message(ScheduledMessageKind.recovery);
    await t.message(ScheduledMessageKind.return_alert);
    await t.message(ScheduledMessageKind.reminder);
    await t.book(inDays(2));
    expect((await read(t.tenantId)).returned.count).toBe(1);
    const other = await setup();
    await other.message(ScheduledMessageKind.reminder);
    await other.book(inDays(2));
    expect((await read(other.tenantId)).returned.count).toBe(0);
  });

  it('counts an appointment once, the waitlist winning, and several messages once', async () => {
    const t = await setup();
    await t.message(ScheduledMessageKind.recovery);
    await t.message(ScheduledMessageKind.return_alert, inDays(1));
    const both = await t.book(inDays(2));
    await t.offer(both.startsAt);
    await t.book(inDays(3));
    const result = await read(t.tenantId);
    expect(result.waitlist.count).toBe(1);
    expect(result.returned.count).toBe(1);
  });

  it('shows nothing from another tenant', async () => {
    const mine = await setup();
    await mine.message(ScheduledMessageKind.recovery);
    await mine.book(inDays(2));
    const other = await setup();
    expect(await read(other.tenantId)).toEqual({
      waitlist: { count: 0, valueCents: 0 },
      returned: { count: 0, valueCents: 0 },
    });
  });
});
