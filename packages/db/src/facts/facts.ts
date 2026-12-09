import { expiryOf, FactKind, FactSource, liveFacts, type FactValue } from '@app/core';
import type { Tx } from '../index.ts';

// JOR-03 (H-127): reads and writes of `contact_facts`. Callers run inside withTenant (RLS); the
// values were validated by `factValueSchema` (closed kinds, never text).

/** The typed columns of one value; the others stay empty (CHECK in the migration). */
function columnsOf(value: FactValue) {
  switch (value.kind) {
    case FactKind.preferredPeriod:
      return { period: value.period, weekdays: [], serviceId: null };
    case FactKind.preferredWeekdays:
      return { period: null, weekdays: value.weekdays, serviceId: null };
    case FactKind.serviceInterest:
      return { period: null, weekdays: [], serviceId: value.serviceId };
    default: {
      const never: never = value;
      return never;
    }
  }
}

interface PatientFacts {
  tenantId: string;
  contactId: string;
  values: readonly FactValue[];
  now: Date;
}

/** What the patient said about himself; a kind the professional already set is kept as is. */
export async function recordPatientFacts(tx: Tx, input: PatientFacts): Promise<void> {
  const { tenantId, contactId, now } = input;
  const expiresAt = expiryOf(FactSource.patient, now);
  for (const value of input.values) {
    const key = { tenantId, contactId, kind: value.kind };
    const current = await tx.contactFact.findUnique({
      where: { tenantId_contactId_kind: key },
      select: { source: true },
    });
    if (current && current.source !== FactSource.patient) continue;
    const data = { ...columnsOf(value), source: FactSource.patient, expiresAt, confirmedAt: null };
    await tx.contactFact.upsert({
      where: { tenantId_contactId_kind: key },
      create: { ...key, ...data },
      update: data,
    });
  }
}

/** The live facts of one contact, with the service name for the panel. */
export async function listContactFacts(tx: Tx, contactId: string, now: Date) {
  const rows = await tx.contactFact.findMany({
    where: { contactId },
    orderBy: { kind: 'asc' },
    include: { service: { select: { name: true } } },
  });
  return liveFacts(rows, now).map(({ service, ...fact }) => ({
    ...fact,
    serviceName: service?.name ?? null,
  }));
}

interface FactRef {
  contactId: string;
  kind: FactKind;
}

export async function removeContactFact(tx: Tx, { contactId, kind }: FactRef): Promise<boolean> {
  const removed = await tx.contactFact.deleteMany({ where: { contactId, kind } });
  return removed.count > 0;
}

/**
 * The owner confirms what the patient said. Period and days become the file's own columns (and
 * the fact goes); the service of interest becomes the professional's, with no expiry.
 */
export async function confirmContactFact(
  tx: Tx,
  { contactId, kind, now }: FactRef & { now: Date },
): Promise<boolean> {
  const fact = await tx.contactFact.findFirst({ where: { contactId, kind } });
  if (!fact || (fact.expiresAt && fact.expiresAt <= now)) return false;
  if (kind === FactKind.serviceInterest) {
    await tx.contactFact.update({
      where: { id: fact.id },
      data: { source: FactSource.professional, confirmedAt: now, expiresAt: null },
    });
    return true;
  }
  const column =
    kind === FactKind.preferredPeriod
      ? { preferredPeriod: fact.period }
      : { preferredWeekdays: fact.weekdays };
  await tx.contact.update({ where: { id: contactId }, data: column });
  await tx.contactFact.delete({ where: { id: fact.id } });
  return true;
}
