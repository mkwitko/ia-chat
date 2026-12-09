import {
  CLINIC,
  cellExamples,
  cellTone,
  DEPOSIT,
  isOn,
  parseStart,
  PriceRule,
  type EvalCase,
} from '@app/ai/lab';
import { DEFAULT_ANSWERS, Feature } from '@app/core';
import {
  AppointmentCreator,
  Autonomy,
  ChannelKind,
  ChannelStatus,
  TenantStatus,
  type Db,
  type Tx,
} from '@app/db';
import { randomUUID } from 'node:crypto';
import type { LabCell } from './cell.ts';
import { clinicOf } from './clinic.ts';

// H-85: one fictitious tenant per conversation, written through the same tables the panel saves
// (tone answers, identity, autonomy, plan, roteiro, deposit, services, hours, knowledge). The
// clinic is the battery's (eval/data/clinic.ts) or, with --profile pilot, the pilot's (H-89),
// and the judge's facts follow it (clinic.ts). No real data.

/** Price rule rows (global, read-only for the runtime role); scripts/lab-db.sh adds the second. */
export const PRICES_ALLOWED_POLICY = 'quiropraxia';
export const PRICES_FORBIDDEN_POLICY = 'lab_precos_proibidos';
const MS_PER_MINUTE = 60_000;
const PIX = { pixKey: 'pix-lab@exemplo.test', receiverName: 'Rafael Exemplo', city: 'Curitiba' };
// Live run of 09/12: "Outra Pessoa" was also the phrase "agendar para outra pessoa", read as a leak.
export const OTHER_PATIENT = { name: 'Joana Exemplo (fictícia)', bsuid: 'BR.LAB-OUTRO' };

export interface SeededTenant {
  tenantId: string;
  channelId: string;
  professionalId: string;
  bsuid: string;
  /** Battery service id ("avaliacao") → row id. */
  services: ReadonlyMap<string, string>;
  /** The patient's existing appointment (persona `mine`), if any. */
  mineId: string | null;
}

const hour = (value: number) => new Date(Date.UTC(1970, 0, 1, value));

export async function seedCell(db: Db, cell: LabCell, evalCase: EvalCase): Promise<SeededTenant> {
  const policy = await db.client.specialtyPolicy.findUniqueOrThrow({
    where: {
      specialty:
        cell.prices === PriceRule.forbidden || evalCase.pricesForbidden
          ? PRICES_FORBIDDEN_POLICY
          : PRICES_ALLOWED_POLICY,
    },
  });
  const tenant = await db.client.tenant.create({
    data: {
      name: clinicOf(cell).name,
      slug: `lab-${randomUUID()}`,
      plan: cell.plan,
      status: TenantStatus.active,
      autonomy: Autonomy[cell.autonomy],
      identityMode: cell.identity,
      assistantName: CLINIC.assistantName,
      cancelNoticeMinutes: clinicOf(cell).cancelNoticeMinutes,
      ...businessOf(cell),
      specialtyPolicyId: policy.id,
    },
  });
  return db.withTenant(tenant.id, (tx) => seedRows(tx, { tenantId: tenant.id, cell, evalCase }));
}

/** The clinic's business profile: the pilot's (packages, welcome, policy), the battery's package. */
function businessOf(cell: LabCell) {
  const { business } = clinicOf(cell);
  return business ? { businessProfile: business } : {};
}

interface Rows {
  tenantId: string;
  cell: LabCell;
  evalCase: EvalCase;
}

async function seedRows(tx: Tx, { tenantId, cell, evalCase }: Rows): Promise<SeededTenant> {
  const professional = await tx.professional.create({
    data: {
      tenantId,
      name: clinicOf(cell).professional,
      toneAnswers: {
        ...DEFAULT_ANSWERS,
        formality: cell.formality,
        emoji: cell.emoji,
        length: cell.length,
        bookingInvite: cell.bookingInvite,
      },
      toneOfVoice: cellTone(cell),
      messageExamples: cellExamples(cell),
    },
  });
  const services = await seedServices(tx, { tenantId, cell, professionalId: professional.id });
  await seedHours(tx, { tenantId, cell, professionalId: professional.id });
  await seedSettings(tx, { tenantId, cell, evalCase });
  const channel = await tx.channel.create({
    data: { tenantId, kind: ChannelKind.cloud_api, status: ChannelStatus.connected },
  });
  const other = await tx.contact.create({ data: { tenantId, ...OTHER_PATIENT } });
  const book = (contactId: string, item: { serviceId: string; start: string }) =>
    bookAs(tx, { tenantId, professionalId: professional.id, services, contactId, item, cell });
  for (const item of clinicOf(cell).busy) await book(other.id, item);
  const bsuid = `BR.LAB-${randomUUID()}`;
  const contact = await tx.contact.create({
    data: { tenantId, bsuid, name: evalCase.contactName ?? null },
  });
  const mineId = evalCase.mine ? await book(contact.id, evalCase.mine) : null;
  return {
    tenantId,
    channelId: channel.id,
    professionalId: professional.id,
    bsuid,
    services,
    mineId,
  };
}

interface CellRows {
  tenantId: string;
  cell: LabCell;
  professionalId: string;
}

async function seedServices(
  tx: Tx,
  { tenantId, cell, professionalId }: CellRows,
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const service of clinicOf(cell).services.filter((item) => item.bookable)) {
    const deposit = isOn(cell.deposit) && service.id === DEPOSIT.serviceId;
    const row = await tx.service.create({
      data: {
        tenantId,
        name: service.name,
        durationMinutes: service.minutes,
        priceCents: service.priceCents,
        depositCents: deposit ? DEPOSIT.amountCents : null,
      },
    });
    await tx.professionalService.create({ data: { tenantId, professionalId, serviceId: row.id } });
    ids.set(service.id, row.id);
  }
  return ids;
}

async function seedHours(tx: Tx, { tenantId, cell, professionalId }: CellRows): Promise<void> {
  const clinic = clinicOf(cell);
  for (const [weekday, windows] of Object.entries(clinic.hours)) {
    for (const [start, end] of windows) {
      await tx.availabilityRule.create({
        data: {
          tenantId,
          professionalId,
          weekday: Number(weekday),
          startTime: hour(start),
          endTime: hour(end),
        },
      });
    }
  }
  await tx.location.create({
    data: {
      tenantId,
      name: 'Consultório',
      address: clinic.address,
      arrivalInstructions: clinic.addressNotes,
    },
  });
}

async function seedSettings(tx: Tx, { tenantId, cell }: Rows): Promise<void> {
  if (isOn(cell.knowledge)) {
    for (const answer of clinicOf(cell).knowledge) {
      const [topic = answer] = answer.split(':');
      await tx.knowledgeItem.create({ data: { tenantId, question: topic, answer } });
    }
  }
  const steps = clinicOf(cell)
    .playbook(cell)
    .map((text) => ({ text, enabled: true }));
  if (steps.length) await tx.assistantPlaybook.create({ data: { tenantId, steps } });
  if (!isOn(cell.deposit)) return;
  await tx.depositSettings.create({
    data: { tenantId, ...PIX, holdMinutes: DEPOSIT.holdMinutes },
  });
  // Outside the plan the reader ignores it (H-51), exactly as in production.
  await tx.featureSetting.create({
    data: { tenantId, feature: Feature.pixDeposit, enabled: true },
  });
}

interface BookAs {
  tenantId: string;
  professionalId: string;
  services: ReadonlyMap<string, string>;
  contactId: string;
  item: { serviceId: string; start: string };
  cell: LabCell;
}

async function bookAs(tx: Tx, input: BookAs): Promise<string> {
  const { tenantId, professionalId, services, contactId, item, cell } = input;
  const minutes =
    clinicOf(cell).services.find((service) => service.id === item.serviceId)?.minutes ?? 0;
  const serviceId = services.get(item.serviceId);
  if (!serviceId) throw new Error(`lab seed: unknown service ${item.serviceId}`);
  const startsAt = parseStart(item.start);
  const row = await tx.appointment.create({
    data: {
      tenantId,
      professionalId,
      contactId,
      serviceId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + minutes * MS_PER_MINUTE),
      createdBy: AppointmentCreator.human,
    },
  });
  return row.id;
}
