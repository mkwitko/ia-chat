import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AppointmentCreator,
  DepositAmountKind,
  DepositOutcome,
  PaymentStatus,
  PrepaymentMode,
  bookAppointment,
  claimExpiredDeposits,
  confirmDeposit,
  confirmDepositByReference,
  createDb,
  loadPrepaymentSettings,
  prepaymentOf,
  type BookRequest,
} from '../index.ts';

// H-85: optional prepayment, the provider confirmation path and tenant isolation of the
// settings. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const LATER = new Date('2027-01-02T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const DEADLINE = new Date('2027-01-01T12:30:00Z');
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let tenantId = '';
let serviceId = '';
let contactId = '';

async function tenantWithSettings() {
  const tenant = await db.client.tenant.create({
    data: { name: 'Pagamento (fictício)', slug: `pre-${randomUUID()}` },
  });
  const id = tenant.id;
  return db.withTenant(id, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId: id, name: 'Dra. Ex' } });
    await tx.availabilityRule.create({
      data: {
        tenantId: id,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    const service = await tx.service.create({
      data: { tenantId: id, name: 'Sessão', durationMinutes: 60, priceCents: 20_000 },
    });
    await tx.depositSettings.create({
      data: {
        tenantId: id,
        pixKey: 'pix@exemplo.com',
        receiverName: 'Clinica Exemplo',
        city: 'Sao Paulo',
        amountKind: DepositAmountKind.percent,
        percent: 25,
      },
    });
    const contact = await tx.contact.create({
      data: { tenantId: id, bsuid: `BR.${randomUUID()}` },
    });
    return { tenantId: id, serviceId: service.id, contactId: contact.id };
  });
}

beforeEach(async () => {
  ({ tenantId, serviceId, contactId } = await tenantWithSettings());
});

const request = (deposit: BookRequest['deposit']): BookRequest => ({
  tenantId,
  contactId,
  serviceId,
  startsAt: MONDAY_9,
  key: randomUUID(),
  createdBy: AppointmentCreator.ai,
  now: NOW,
  deposit,
});

const read = () =>
  db.withTenant(tenantId, async (tx) => ({
    payment: await tx.payment.findFirst(),
    messages: await tx.scheduledMessage.count(),
  }));

async function book(deposit: BookRequest['deposit']) {
  const booked = await bookAppointment(db, request(deposit));
  if (!booked.ok) throw new Error(booked.error);
  const { payment } = await read();
  return payment?.id ?? '';
}

describe('prepayment rule (H-85)', () => {
  it('computes the amount from the catalog price and the saved percent', async () => {
    const settings = await db.withTenant(tenantId, (tx) => loadPrepaymentSettings(tx, tenantId));
    const service = { priceCents: 20_000, depositCents: null, depositPercent: null };
    expect(prepaymentOf(settings, service)).toEqual({
      amountCents: 5_000,
      required: true,
      holdMinutes: 30,
    });
    const none = settings && { ...settings, mode: PrepaymentMode.none };
    expect(prepaymentOf(none, service)).toBeNull();
  });

  it('keeps one tenant from reading another tenant settings (RLS)', async () => {
    const other = await tenantWithSettings();
    const seen = await db.withTenant(other.tenantId, (tx) => loadPrepaymentSettings(tx, tenantId));
    expect(seen).toBeNull();
    const all = await db.withTenant(other.tenantId, (tx) => tx.depositSettings.findMany());
    expect(all.map((row) => row.tenantId)).toEqual([other.tenantId]);
  });

  it('optional prepayment books and reminds at once, and is never released', async () => {
    const paymentId = await book({ amountCents: 5_000, expiresAt: null });
    const before = await read();
    expect(before.messages).toBeGreaterThan(0);
    expect(await db.withTenant(tenantId, (tx) => claimExpiredDeposits(tx, LATER))).toEqual([]);
    expect(await confirmDeposit(db, { tenantId, paymentId, now: LATER })).toBe(
      DepositOutcome.confirmed,
    );
    const after = await read();
    expect(after.payment?.status).toBe(PaymentStatus.paid);
    expect(after.messages).toBe(before.messages);
  });
});

describe('confirmDepositByReference (H-85)', () => {
  const confirm = (reference: string, amountCents: number) =>
    confirmDepositByReference(db, {
      tenantId,
      confirmation: { reference, amountCents, paidAt: NOW },
      now: NOW,
    });

  it('marks paid once, idempotent, and starts the reminders of a held booking', async () => {
    const paymentId = await book({ amountCents: 5_000, expiresAt: DEADLINE });
    expect((await read()).messages).toBe(0);
    expect(await confirm(paymentId, 5_000)).toBe(DepositOutcome.confirmed);
    expect(await confirm(paymentId, 5_000)).toBe(DepositOutcome.confirmed);
    const { payment, messages } = await read();
    expect(payment).toMatchObject({ status: PaymentStatus.paid, paidAt: NOW });
    expect(messages).toBeGreaterThan(0);
  });

  it('refuses another amount and an unknown reference', async () => {
    const paymentId = await book({ amountCents: 5_000, expiresAt: DEADLINE });
    expect(await confirm(paymentId, 4_999)).toBe(DepositOutcome.amountMismatch);
    expect((await read()).payment?.status).toBe(PaymentStatus.pending);
    expect(await confirm('not-a-uuid', 5_000)).toBe(DepositOutcome.notFound);
    expect(await confirm(randomUUID(), 5_000)).toBe(DepositOutcome.notFound);
  });

  it('cannot confirm across tenants', async () => {
    const paymentId = await book({ amountCents: 5_000, expiresAt: DEADLINE });
    const other = await tenantWithSettings();
    const outcome = await confirmDepositByReference(db, {
      tenantId: other.tenantId,
      confirmation: { reference: paymentId, amountCents: 5_000, paidAt: NOW },
      now: NOW,
    });
    expect(outcome).toBe(DepositOutcome.notFound);
  });
});
