import { PackageEntryReason } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import { contactPackages } from './balance.ts';

// Research 09 #7: "Compareceu" uses one session per person attended (a couple: two, H-273), from the
// client's oldest package that still has one; a mark turned to "Faltou" gives them back.

const USE = 1;
const GIVE_BACK = -1;

interface Debit {
  tenantId: string;
  contactId: string;
  appointmentId: string;
  attended: boolean;
  people: number;
}

const times = <T>(count: number, value: T): T[] =>
  Array.from({ length: Math.max(count, 0) }, () => value);

/** Runs in the attendance transaction. The lock on the client's packages serialises two marks. */
export async function syncPackageDebit(tx: Tx, debit: Debit): Promise<void> {
  const { tenantId, contactId, appointmentId, attended, people } = debit;
  const locked = await tx.$queryRaw<{ id: string }[]>`
    select id from client_packages where contact_id = ${contactId}::uuid for update`;
  if (locked.length === 0) return;
  const sums = await tx.packageEntry.groupBy({
    by: ['packageId'],
    where: { appointmentId },
    _sum: { delta: true },
  });
  // The package id once per session this appointment holds now.
  const held = sums.flatMap((row) => times(row._sum.delta ?? 0, row.packageId));
  const entry = attended
    ? { delta: USE, reason: PackageEntryReason.attended }
    : { delta: GIVE_BACK, reason: PackageEntryReason.attendance_undone };
  const packageIds = attended
    ? (await contactPackages(tx, contactId))
        .flatMap((item) => times(item.remaining, item.id))
        .slice(0, Math.max(people - held.length, 0))
    : held;
  // One row per session: the ledger only takes +1 and -1.
  await tx.packageEntry.createMany({
    data: packageIds.map((packageId) => ({ tenantId, packageId, appointmentId, ...entry })),
  });
}
