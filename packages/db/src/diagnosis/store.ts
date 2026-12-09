import type { Prisma } from '../../generated/prisma/client.ts';
import { DiagnosisKind, DiagnosisSeverity } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// H-175, H-176: findings are stored once per tenant, kind and subject. A run that sees the same
// finding again only moves `last_seen_at`; one that no longer sees it resolves it. The caller
// decides which kinds a run is allowed to resolve, so the calendar job never closes a tool finding.

export interface Finding {
  kind: DiagnosisKind;
  subject: string;
  severity: DiagnosisSeverity;
  /** Numbers and codes only (RN-38). */
  detail: Prisma.InputJsonObject;
}

export interface DiagnosisRow {
  id: string;
  kind: DiagnosisKind;
  subject: string;
  severity: DiagnosisSeverity;
  detail: Prisma.JsonValue;
  firstSeenAt: Date;
  lastSeenAt: Date;
  resolvedAt: Date | null;
  notifiedAt: Date | null;
}

const keyOf = ({ kind, subject }: Pick<Finding, 'kind' | 'subject'>): string =>
  JSON.stringify([kind, subject]);

export interface SyncInput {
  tenantId: string;
  /** The kinds this run looked at: only their active rows can be resolved by it. */
  kinds: readonly DiagnosisKind[];
  findings: readonly Finding[];
  now: Date;
}

export interface SyncResult {
  opened: number;
  resolved: number;
}

export async function syncDiagnoses(
  tx: Tx,
  { tenantId, kinds, findings, now }: SyncInput,
): Promise<SyncResult> {
  const active = await tx.diagnosis.findMany({
    where: { kind: { in: [...kinds] }, resolvedAt: null },
  });
  const known = new Map(active.map((row) => [keyOf(row), row]));
  const seen = new Set(findings.map(keyOf));
  let opened = 0;
  for (const finding of findings) {
    const row = known.get(keyOf(finding));
    if (row) {
      const { severity, detail } = finding;
      await tx.diagnosis.update({
        where: { id: row.id },
        data: { lastSeenAt: now, severity, detail },
      });
      continue;
    }
    await tx.diagnosis.create({
      data: { tenantId, ...finding, firstSeenAt: now, lastSeenAt: now },
    });
    opened += 1;
  }
  const gone = active.filter((row) => !seen.has(keyOf(row)));
  if (gone.length > 0)
    await tx.diagnosis.updateMany({
      where: { id: { in: gone.map((row) => row.id) } },
      data: { resolvedAt: now },
    });
  await countActive(tx, tenantId);
  return { opened, resolved: gone.length };
}

/** Keeps `tenants.active_diagnoses` true to the rows: the operator's list reads it. */
async function countActive(tx: Tx, tenantId: string): Promise<void> {
  const activeDiagnoses = await tx.diagnosis.count({ where: { resolvedAt: null } });
  await tx.tenant.update({ where: { id: tenantId }, data: { activeDiagnoses } });
}

/** A finding the system fixed on its own: stored for the record, closed at once, never pushed. */
export async function recordResolved(
  tx: Tx,
  { tenantId, finding, now }: { tenantId: string; finding: Finding; now: Date },
): Promise<void> {
  await tx.diagnosis.create({
    data: {
      tenantId,
      ...finding,
      firstSeenAt: now,
      lastSeenAt: now,
      resolvedAt: now,
      notifiedAt: now,
    },
  });
}

/** What the panel shows: the active findings, the most serious first. */
export async function activeDiagnoses(tx: Tx): Promise<DiagnosisRow[]> {
  const rows: DiagnosisRow[] = await tx.diagnosis.findMany({
    where: { resolvedAt: null },
    orderBy: [{ firstSeenAt: 'asc' }],
  });
  return rows.sort((a, b) => rank(b.severity) - rank(a.severity));
}

const rank = (severity: DiagnosisSeverity): number =>
  severity === DiagnosisSeverity.critical ? 1 : 0;

/** Active findings the professional has not been pushed about yet. */
export function unnotifiedDiagnoses(tx: Tx): Promise<DiagnosisRow[]> {
  return tx.diagnosis.findMany({ where: { resolvedAt: null, notifiedAt: null } });
}

export async function markNotified(tx: Tx, ids: readonly string[], now: Date): Promise<void> {
  await tx.diagnosis.updateMany({ where: { id: { in: [...ids] } }, data: { notifiedAt: now } });
}

/** Whether a finding with this kind and subject ever existed, active or resolved. */
export async function seenBefore(
  tx: Tx,
  { kind, subject }: Pick<Finding, 'kind' | 'subject'>,
): Promise<boolean> {
  return (await tx.diagnosis.count({ where: { kind, subject } })) > 0;
}
