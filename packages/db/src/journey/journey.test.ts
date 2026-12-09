import { randomUUID } from 'node:crypto';
import {
  JourneyEvent as CoreEvent,
  JourneySource as CoreSource,
  JourneyStage as CoreStage,
} from '@app/core';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AppointmentCreator,
  Attendance,
  bookAppointment,
  cancelAppointment,
  confirmAppointment,
  createDb,
  emitJourneyEvent,
  JourneyEventKind,
  JourneySource,
  JourneyStage,
  markAttendance,
} from '../index.ts';

// JOR-02 (H-126): the event and the conversation's snapshot commit together; agenda writes emit
// their event in their own transaction. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const AFTER = new Date('2027-01-05T12:00:00Z');
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);
const ROLLBACK = 'rollback';

let tenantId = '';
let serviceId = '';
let contactId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Jornada (fictício)', slug: `jor02-${randomUUID()}` },
  });
  tenantId = tenant.id;
  ({ serviceId, contactId } = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const rule = { weekday: 1, startTime: at('09:00'), endTime: at('12:00') };
    await tx.availabilityRule.create({
      data: { tenantId, professionalId: professional.id, ...rule },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    return { serviceId: service.id, contactId: contact.id };
  }));
});

async function openConversation() {
  return db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    return tx.conversation.create({ data: { tenantId, channelId: channel.id, contactId } });
  });
}

const stageNow = (conversationId: string) =>
  db.withTenant(tenantId, (tx) =>
    tx.conversation.findUniqueOrThrow({ where: { id: conversationId } }),
  );
const kinds = () =>
  db.withTenant(tenantId, async (tx) =>
    (await tx.journeyEvent.findMany({ orderBy: { id: 'asc' } })).map((e) => e.kind),
  );

const priceAsked = () => ({
  tenantId,
  contactId,
  kind: JourneyEventKind.price_asked,
  source: JourneySource.patient,
  now: NOW,
});

describe('emitJourneyEvent', () => {
  it('writes the event and the snapshot in one transaction', async () => {
    const conversation = await openConversation();
    await expect(
      db.withTenant(tenantId, async (tx) => {
        await emitJourneyEvent(tx, priceAsked());
        throw new Error(ROLLBACK);
      }),
    ).rejects.toThrow(ROLLBACK);
    expect(await kinds()).toEqual([]);
    expect((await stageNow(conversation.id)).journeyStage).toBeNull();

    await db.withTenant(tenantId, (tx) => emitJourneyEvent(tx, priceAsked()));
    const row = await stageNow(conversation.id);
    expect(row.journeyStage).toBe(JourneyStage.interest);
    expect(row.journeyStageAt).toEqual(NOW);
  });

  it('keeps the event of a contact without a conversation', async () => {
    const stage = await db.withTenant(tenantId, (tx) => emitJourneyEvent(tx, priceAsked()));
    expect(stage).toBeNull();
    const [event] = await db.withTenant(tenantId, (tx) => tx.journeyEvent.findMany());
    expect(event?.conversationId).toBeNull();
  });

  it('has no text column and mirrors the core enums', async () => {
    const columns = await db.client.$queryRaw<{ data_type: string }[]>`
      select data_type from information_schema.columns where table_name = 'journey_events'`;
    const types = new Set(columns.map((c) => c.data_type));
    for (const free of ['text', 'character varying', 'json', 'jsonb'])
      expect(types).not.toContain(free);
    expect(Object.values(JourneyStage)).toEqual(Object.values(CoreStage));
    expect(Object.values(JourneyEventKind)).toEqual(Object.values(CoreEvent));
    expect(Object.values(JourneySource)).toEqual(Object.values(CoreSource));
  });
});

describe('agenda writes emit the journey', () => {
  it('booked, confirmed, attended; a cancel goes back to service_clarified', async () => {
    const conversation = await openConversation();
    const base = { tenantId, contactId, now: NOW };
    const booked = await bookAppointment(db, {
      ...base,
      serviceId,
      startsAt: MONDAY_9,
      key: `k-${randomUUID()}`,
      createdBy: AppointmentCreator.ai,
    });
    if (!booked.ok) throw new Error(booked.error);
    const appointmentId = booked.value.id;
    expect((await stageNow(conversation.id)).journeyStage).toBe(JourneyStage.booked);

    await confirmAppointment(db, { ...base, appointmentId });
    expect((await stageNow(conversation.id)).journeyStage).toBe(JourneyStage.confirmed);

    await markAttendance(db, { tenantId, appointmentId, outcome: Attendance.attended, now: AFTER });
    expect((await stageNow(conversation.id)).journeyStage).toBe(JourneyStage.attended);

    const again = await bookAppointment(db, {
      ...base,
      serviceId,
      startsAt: new Date('2027-01-11T12:00:00Z'),
      key: `k-${randomUUID()}`,
      createdBy: AppointmentCreator.human,
    });
    if (!again.ok) throw new Error(again.error);
    await cancelAppointment(db, {
      ...base,
      appointmentId: again.value.id,
      createdBy: AppointmentCreator.human,
    });
    expect((await stageNow(conversation.id)).journeyStage).toBe(JourneyStage.service_clarified);
    expect(await kinds()).toEqual([
      JourneyEventKind.booked,
      JourneyEventKind.confirmed,
      JourneyEventKind.attended,
      JourneyEventKind.booked,
      JourneyEventKind.cancelled,
    ]);
    const sources = await db.withTenant(tenantId, (tx) =>
      tx.journeyEvent.findMany({ orderBy: { id: 'asc' }, select: { source: true } }),
    );
    expect(sources.map((s) => s.source)).toEqual([
      JourneySource.assistant,
      JourneySource.assistant,
      JourneySource.professional,
      JourneySource.professional,
      JourneySource.professional,
    ]);
  });
});
