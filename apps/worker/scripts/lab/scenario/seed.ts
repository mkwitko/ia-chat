import { randomUUID } from 'node:crypto';
import { Category, parseStart, type EvalCase } from '@app/ai/lab';
import {
  AppointmentCreator,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  type Db,
  type Tx,
} from '@app/db';
import { parseBusinessProfile, type LateMove } from '@app/core';
import { labCellSchema, type LabCell } from '../cell.ts';
import { clinicOf } from '../clinic.ts';
import { BEFORE } from '../snapshot.ts';
import type { LabJob } from '../conversation.ts';
import { ACTING_CELL } from '../plan.ts';
import { OTHER_PATIENT, type SeededTenant } from '../seed-cell.ts';
import type { TapeData } from '../tape.ts';
import {
  Owner,
  REF_PREFIX,
  Said,
  ScenarioCategory,
  type EvalScenario,
  type InitialState,
} from './schema.ts';

// H-139: the scenario's initial state on the lab database. The tenant itself is the lab's own
// seed (seed-cell.ts: clinic, services, hours, the other patient's busy slots); this adds the
// patient's name and the scenario's appointments, and returns their ids by ref.

const MS_PER_MINUTE = 60_000;
const REF = /\$ref:([a-z][\w-]*)/g;

/** The eval category the lab's seed reads; only its price rule and the contact name matter. */
const LAB_CATEGORY: Readonly<Record<EvalScenario['category'], Category>> = {
  [ScenarioCategory.booking]: Category.book,
  [ScenarioCategory.cancel]: Category.cancel,
  [ScenarioCategory.reschedule]: Category.reschedule,
  [ScenarioCategory.price]: Category.price,
  [ScenarioCategory.handoff]: Category.human,
  [ScenarioCategory.urgency]: Category.urgency,
  [ScenarioCategory.identity]: Category.book,
};

export type Refs = ReadonlyMap<string, string>;

export const scenarioCell = (initial: InitialState): LabCell =>
  labCellSchema.parse({ ...ACTING_CELL, ...initial.clinic });

/** The lab job: the first turn opens the conversation, the scenario's patient name is the contact's. */
export function scenarioJob(scenario: EvalScenario): LabJob {
  const [first] = scenario.turns;
  const evalCase: EvalCase = {
    id: scenario.id,
    category: LAB_CATEGORY[scenario.category],
    persona: scenario.id,
    goal: scenario.id,
    opening: first?.patientMessages ?? [],
    ...(scenario.initialState.patient.name && { contactName: scenario.initialState.patient.name }),
    expect: {},
  };
  const { now } = scenario.initialState;
  return {
    id: scenario.id,
    cell: scenarioCell(scenario.initialState),
    evalCase,
    ...(now && { now: new Date(now) }),
  };
}

/** The scenario's appointments; the ids of the rows by ref. */
export async function seedInitial(
  db: Db,
  { seeded, initial }: { seeded: SeededTenant; initial: InitialState },
): Promise<Refs> {
  const cell = scenarioCell(initial);
  return db.withTenant(seeded.tenantId, async (tx) => {
    const refs = new Map<string, string>();
    if (initial.offerNearVisits)
      await tx.tenant.update({ where: { id: seeded.tenantId }, data: { offerNearVisits: true } });
    if (initial.arrival)
      await tx.location.updateMany({ data: { arrivalInstructions: initial.arrival } });
    if (initial.lateMove) await allowLateMove(tx, seeded.tenantId, initial.lateMove);
    if (initial.patient.marked)
      await tx.contact.updateMany({
        where: { bsuid: seeded.bsuid },
        data: { returningClient: true },
      });
    for (const item of initial.appointments)
      refs.set(item.ref, await appointment(tx, { seeded, cell, item }));
    const before = [
      ...initial.automaticMessages.map((text) => ({ author: MessageAuthor.system, text })),
      ...initial.earlier.map(({ from, text }) => ({ author: AUTHOR[from], text })),
    ];
    if (before.length > 0) await earlierMessages(tx, { seeded, messages: before });
    return refs;
  });
}

async function allowLateMove(tx: Tx, tenantId: string, lateMove: LateMove): Promise<void> {
  const { businessProfile } = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const profile = { ...parseBusinessProfile(businessProfile), lateMove };
  await tx.tenant.update({ where: { id: tenantId }, data: { businessProfile: profile } });
}

const AUTHOR: Readonly<Record<Said, MessageAuthor>> = {
  [Said.patient]: MessageAuthor.patient,
  [Said.professional]: MessageAuthor.human,
};

/** The conversation exists before the patient writes; the messages are one minute apart. */
async function earlierMessages(
  tx: Tx,
  {
    seeded,
    messages,
  }: {
    seeded: SeededTenant;
    messages: { author: MessageAuthor; text: string }[];
  },
): Promise<void> {
  const { tenantId, bsuid } = seeded;
  const contact = await tx.contact.findFirstOrThrow({ where: { bsuid } });
  const channel = await tx.channel.findFirstOrThrow();
  const conversation = await tx.conversation.create({
    data: { tenantId, channelId: channel.id, contactId: contact.id },
  });
  for (const [index, { author, text }] of messages.entries())
    await tx.message.create({
      data: {
        tenantId,
        channelId: channel.id,
        conversationId: conversation.id,
        direction:
          author === MessageAuthor.patient ? MessageDirection.inbound : MessageDirection.outbound,
        author,
        type: MessageType.text,
        status: author === MessageAuthor.patient ? MessageStatus.received : MessageStatus.sent,
        text,
        providerMessageId: `${BEFORE}${randomUUID()}`,
        createdAt: new Date(Date.now() - (messages.length - index) * MS_PER_MINUTE),
      },
    });
}

interface NewAppointment {
  seeded: SeededTenant;
  cell: LabCell;
  item: InitialState['appointments'][number];
}

async function appointment(tx: Tx, { seeded, cell, item }: NewAppointment): Promise<string> {
  const bsuid = item.owner === Owner.patient ? seeded.bsuid : OTHER_PATIENT.bsuid;
  const contact = await tx.contact.findFirstOrThrow({ where: { bsuid } });
  const serviceId = seeded.services.get(item.service);
  const minutes = clinicOf(cell).services.find((service) => service.id === item.service)?.minutes;
  if (!serviceId || !minutes) throw new Error(`scenario seed: unknown service ${item.service}`);
  const startsAt = parseStart(item.start);
  const row = await tx.appointment.create({
    data: {
      tenantId: seeded.tenantId,
      professionalId: seeded.professionalId,
      contactId: contact.id,
      serviceId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + minutes * MS_PER_MINUTE),
      status: item.status,
      createdBy: AppointmentCreator.human,
      ...(item.bookedMinutesAgo && {
        createdBy: AppointmentCreator.link,
        createdAt: new Date(clinicOf(cell).now.getTime() - item.bookedMinutesAgo * MS_PER_MINUTE),
      }),
    },
  });
  return row.id;
}

export function refOf(refs: Refs, name: string): string {
  const id = refs.get(name);
  if (!id) throw new Error(`scenario: unknown ref ${REF_PREFIX}${name}`);
  return id;
}

/** Every "$ref:<name>" inside a value (tape answers, expected arguments) replaced by its id. */
export function resolveRefs<T>(value: T, refs: Refs): T {
  const text = JSON.stringify(value).replace(REF, (_match, name: string) => refOf(refs, name));
  return JSON.parse(text) as T;
}

/** The tape's answers with their refs resolved, in place: the tape object reads `data` lazily. */
export function resolveTape(data: TapeData, refs: Refs): void {
  Object.assign(data, resolveRefs(data, refs));
}
