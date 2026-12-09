import { randomUUID } from 'node:crypto';
import { PLANS } from '@app/core';
import {
  AppointmentCreator,
  DigestAction,
  AppointmentStatus,
  Plan,
  createDb,
  type Db,
} from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { digestSentence } from './digest-text.ts';
import { readWeeklyReport } from './weekly-report.ts';
import { weeklyEmail, weeklyLines, weeklyNotice, type WeeklyReport } from './weekly-text.ts';
import { WEEKLY_CRON } from './wiring.ts';

// Research 09 #2: every Monday the owner gets five lines of counts. Never a patient's name or
// a message; the owner can turn it off.

const db: Db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const PATIENT = 'Joana Fictícia Souza';
// Mon 2027-01-11 08:00 in Sao Paulo: the week reported is Mon 01-04 to Sun 01-10.
const NOW = new Date('2027-01-11T11:00:00Z');
const IN_WEEK = new Date('2027-01-05T12:00:00Z');
const BEFORE = new Date('2027-01-02T12:00:00Z');
const PRICE = 20_000;
const HOUR = 3_600_000;

async function seed(enabled: boolean, plan: Plan = Plan.pro) {
  const tenant = await db.client.tenant.create({
    data: { name: 'Semana (fictício)', slug: `wk-${randomUUID()}`, weeklyReport: enabled, plan },
  });
  const tenantId = tenant.id;
  await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: PRICE },
    });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: PATIENT },
    });
    const base = { tenantId, professionalId: professional.id, contactId: contact.id };
    const book = (startsAt: Date, status: AppointmentStatus, createdAt: Date) =>
      tx.appointment.create({
        data: {
          ...base,
          serviceId: service.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR),
          status,
          createdBy: AppointmentCreator.ai,
          createdAt,
        },
      });
    await book(IN_WEEK, AppointmentStatus.completed, BEFORE);
    await book(new Date(IN_WEEK.getTime() + 2 * HOUR), AppointmentStatus.scheduled, IN_WEEK);
    await tx.knowledgeItem.create({ data: { tenantId, question: 'Aceita convênio?' } });
  });
  return tenantId;
}

const SAMPLE: WeeklyReport = {
  from: '2027-01-04',
  to: '2027-01-10',
  answered: 12,
  booked: 4,
  attended: 6,
  valueCents: 108_000,
  withRecovered: true,
  unanswered: 2,
  minSample: 5,
  monthCount: 7,
  monthValueCents: 150_000,
  feeCents: 19_700,
  digest: {
    newContacts: 5,
    booked: 2,
    interested: 3,
    emptySlots: 12,
    actions: [DigestAction.priceNoBooking, DigestAction.emptySlots],
  },
};

describe('weekly report', () => {
  it('reads last week from rows, in the tenant timezone', async () => {
    const tenantId = await seed(true);
    const report = await db.withTenant(tenantId, (tx) =>
      readWeeklyReport(tx, { tenantId, now: NOW }),
    );
    expect(report).toEqual({
      from: '2027-01-04',
      to: '2027-01-10',
      answered: 0,
      booked: 1,
      attended: 1,
      valueCents: PRICE,
      withRecovered: true,
      unanswered: 1,
      minSample: 5,
      monthCount: 1,
      monthValueCents: PRICE,
      feeCents: null,
      digest: { newContacts: 0, booked: 0, interested: 0, emptySlots: 0, actions: [] },
    });
  });

  it('leaves the recovered money out below Pro (H-56)', async () => {
    const tenantId = await seed(true, Plan.agenda);
    const report = await db.withTenant(tenantId, (tx) =>
      readWeeklyReport(tx, { tenantId, now: NOW }),
    );
    expect(report?.withRecovered).toBe(false);
    const lines = weeklyLines({ ...SAMPLE, withRecovered: false });
    expect(lines).toHaveLength(4);
    expect(lines.join()).not.toContain('Recuperado');
  });

  it('carries the plan fee when the tenant has a subscription (VEN-02)', async () => {
    const tenantId = await seed(true);
    await db.client.tenant.update({
      where: { id: tenantId },
      data: { billingSubscriptionId: `sub_${randomUUID()}` },
    });
    const report = await db.withTenant(tenantId, (tx) =>
      readWeeklyReport(tx, { tenantId, now: NOW }),
    );
    expect(report?.feeCents).toBe(PLANS.pro.monthlyCents);
  });

  it('is off when the owner turned it off', async () => {
    const tenantId = await seed(false);
    const report = await db.withTenant(tenantId, (tx) =>
      readWeeklyReport(tx, { tenantId, now: NOW }),
    );
    expect(report).toBeNull();
  });

  it('writes five lines of counts and the money only with enough sample', () => {
    const lines = weeklyLines({ ...SAMPLE, feeCents: null });
    expect(lines).toHaveLength(5);
    expect(lines[3]).toContain('R$');
    const small = weeklyLines({ ...SAMPLE, attended: 2, feeCents: null });
    expect(small[3]).toContain('ainda sem dados');
    expect(small[3]).not.toContain('R$');
  });

  it('sets the month to date against the monthly fee (VEN-02)', () => {
    const lines = weeklyLines(SAMPLE);
    expect(lines).toHaveLength(6);
    expect(lines[4]?.replaceAll('\u00a0', ' ')).toBe(
      'No mês até agora o assistente trouxe R$ 1.500,00. Sua mensalidade é R$ 197,00.',
    );
  });

  it('leaves the fee line out below the sample, without a fee and below Pro (VEN-02)', () => {
    for (const change of [{ monthCount: 4 }, { feeCents: null }, { withRecovered: false }]) {
      const lines = weeklyLines({ ...SAMPLE, ...change });
      expect(lines.join()).not.toContain('mensalidade');
    }
  });

  it('never carries a patient name or message text', () => {
    const email = weeklyEmail({ to: 'dono@exemplo.test', report: SAMPLE, panelUrl: 'https://x' });
    const notice = weeklyNotice(SAMPLE);
    const all = `${email.subject}${email.text}${notice.title}${notice.body}`;
    expect(all).not.toContain(PATIENT);
    expect(all).not.toContain('convênio');
    expect(email.text).toContain('https://x/resultados');
  });

  it('puts the digest in the e-mail and the push (H-170)', () => {
    const email = weeklyEmail({ to: 'dono@exemplo.test', report: SAMPLE, panelUrl: 'https://x' });
    const sentence = digestSentence(SAMPLE.digest);
    expect(email.text).toContain(sentence);
    expect(email.text).toContain('Ver os horários vagos: https://x/agenda');
    expect(weeklyNotice(SAMPLE).body).toBe(sentence);
    const none = weeklyEmail({
      to: 'dono@exemplo.test',
      report: { ...SAMPLE, digest: { ...SAMPLE.digest, actions: [] } },
      panelUrl: 'https://x',
    });
    expect(none.text).not.toContain('Próximos passos');
  });

  it('runs on Mondays at 08:00', () => {
    expect(WEEKLY_CRON).toBe('0 8 * * 1');
  });
});
