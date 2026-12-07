import { randomUUID } from 'node:crypto';
import { AppointmentStatus, createDb, FeatureKey, type Db } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { buildDailyNotice } from '../notify/daily-notice.ts';
import type { Notice } from '../notify/reasons.ts';
import { sendDailySummary } from './daily-summary.ts';
import { summaryCron } from './summary-schedule.ts';

// H-108: the morning push has counts and times, never a name or message text.

const db: Db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const PATIENT_NAME = 'Maria Fictícia da Silva';
// Tue 2027-01-05 10:30 UTC = 07:30 in Sao Paulo.
const NOW = new Date('2027-01-05T10:30:00Z');
const HOUR_MS = 3_600_000;
const SLOT_8 = new Date('2027-01-05T11:00:00Z');
const SLOT_15 = new Date('2027-01-05T18:00:00Z');
const YESTERDAY = new Date('2027-01-04T15:00:00Z');

async function world({ on }: { on: boolean }) {
  const tenant = await db.client.tenant.create({
    data: { name: 'Resumo do dia (fictício)', slug: `ds-${randomUUID()}` },
  });
  const tenantId = tenant.id;
  await db.withTenant(tenantId, async (tx) => {
    if (on)
      await tx.featureSetting.create({
        data: { tenantId, feature: FeatureKey.daily_summary, enabled: true },
      });
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: PATIENT_NAME },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    await tx.conversation.create({
      data: {
        tenantId,
        channelId: channel.id,
        contactId: contact.id,
        control: 'human',
        unreadCount: 2,
      },
    });
    const starts: [Date, AppointmentStatus][] = [
      [SLOT_8, AppointmentStatus.scheduled],
      [SLOT_15, AppointmentStatus.confirmed],
      [YESTERDAY, AppointmentStatus.scheduled],
      [SLOT_15, AppointmentStatus.cancelled],
    ];
    for (const [startsAt, status] of starts)
      await tx.appointment.create({
        data: {
          tenantId,
          professionalId: professional.id,
          contactId: contact.id,
          serviceId: service.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR_MS),
          status,
        },
      });
    await tx.sessionCharge.create({
      data: {
        tenantId,
        contactId: contact.id,
        kind: 'session',
        description: 'Sessão',
        amountCents: 18_000,
      },
    });
  });
  return tenantId;
}

async function run(tenantId: string) {
  const sent: Notice[] = [];
  const after = await db.withTenant(tenantId, (tx) =>
    sendDailySummary(tx, { tenantId, now: NOW }, (notice) => {
      sent.push(notice);
      return Promise.resolve();
    }),
  );
  await after?.();
  return sent;
}

describe('daily summary (H-108)', () => {
  it('counts today, the Pix to confirm, the waiting chats and yesterday to mark', async () => {
    const [notice] = await run(await world({ on: true }));
    expect(notice?.body).toBe(
      '2 atendimentos hoje, de 08:00 a 15:00. 1 Pix para confirmar. 1 conversa esperando você. 1 atendimento de ontem para marcar.',
    );
    expect(notice?.url).toBe('/agenda?dia=2027-01-05');
    expect(JSON.stringify(notice)).not.toContain(PATIENT_NAME);
  });

  it('sends nothing with the feature off, which is how it is born', async () => {
    expect(await run(await world({ on: false }))).toEqual([]);
  });

  it('sends nothing for a day with nothing to say', () => {
    const empty = { day: '2027-01-05', today: [], toConfirm: 0, waiting: 0, toMark: 0 };
    expect(buildDailyNotice(empty, 'America/Sao_Paulo')).toBeUndefined();
  });

  it('runs at 07:30 by default', () => {
    expect(summaryCron(450)).toBe('30 7 * * *');
  });
});
