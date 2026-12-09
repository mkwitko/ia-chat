import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../index.ts';
import { DiagnosisKind, DiagnosisSeverity, ToolOutcome } from '../../generated/prisma/enums.ts';
import { operatorDiagnoses } from './operator.ts';
import {
  activeDiagnoses,
  markNotified,
  recordResolved,
  syncDiagnoses,
  unnotifiedDiagnoses,
  type Finding,
} from './store.ts';
import { pruneToolCalls, recordToolCall, TOOL_CALL_RETENTION_DAYS } from './tool-calls.ts';

// H-175: one active row per tenant, kind and subject; a repeated run moves last_seen_at; a run that
// no longer sees the finding resolves it, but only for the kinds it looked at.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const T0 = new Date('2027-01-10T10:00:00Z');
const T1 = new Date('2027-01-10T11:00:00Z');
const T2 = new Date('2027-01-10T12:00:00Z');
const SECRET_NOTE = 'dor nas costas há duas semanas';

const finding = (subject: string, kind: DiagnosisKind = DiagnosisKind.tool_errors): Finding => ({
  kind,
  subject,
  severity: DiagnosisSeverity.warning,
  detail: { failed: 4, total: 10 },
});

let tenantId = '';
let otherId = '';
const mk = async () =>
  (await db.client.tenant.create({ data: { name: 'Diag (fictício)', slug: `dg-${randomUUID()}` } }))
    .id;

beforeEach(async () => {
  tenantId = await mk();
  otherId = await mk();
});

const sync = (
  findings: Finding[],
  now: Date,
  kinds: DiagnosisKind[] = [DiagnosisKind.tool_errors],
) => db.withTenant(tenantId, (tx) => syncDiagnoses(tx, { tenantId, kinds, findings, now }));
const active = () => db.withTenant(tenantId, (tx) => activeDiagnoses(tx));

describe('syncDiagnoses', () => {
  it('opens a finding once and only moves last_seen_at on a repeat', async () => {
    expect(await sync([finding('reservar')], T0)).toEqual({ opened: 1, resolved: 0 });
    expect(await sync([finding('reservar')], T1)).toEqual({ opened: 0, resolved: 0 });
    const [row, ...rest] = await active();
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({ firstSeenAt: T0, lastSeenAt: T1, resolvedAt: null });
  });

  it('resolves what the run no longer sees, and reopens it as a new row later', async () => {
    await sync([finding('reservar')], T0);
    expect(await sync([], T1)).toEqual({ opened: 0, resolved: 1 });
    expect(await active()).toHaveLength(0);
    await sync([finding('reservar')], T2);
    const rows = await db.withTenant(tenantId, (tx) => tx.diagnosis.findMany());
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.resolvedAt === null)).toHaveLength(1);
  });

  it('never resolves a kind the run did not look at', async () => {
    await sync([finding('reservar')], T0);
    const calendar = finding('event_missing:x', DiagnosisKind.calendar_divergence);
    await sync([calendar], T1, [DiagnosisKind.calendar_divergence]);
    await sync([], T2, [DiagnosisKind.calendar_divergence]);
    const left = await active();
    expect(left.map((row) => row.kind)).toEqual([DiagnosisKind.tool_errors]);
  });

  it('refuses two active rows for the same finding at the database', async () => {
    await sync([finding('reservar')], T0);
    const clash = db.withTenant(tenantId, (tx) =>
      tx.diagnosis.create({
        data: { tenantId, ...finding('reservar'), firstSeenAt: T0, lastSeenAt: T0 },
      }),
    );
    await expect(clash).rejects.toThrow();
  });

  it('keeps tenants apart', async () => {
    await sync([finding('reservar')], T0);
    const mine = await db.withTenant(otherId, (tx) => activeDiagnoses(tx));
    expect(mine).toEqual([]);
  });

  it('lists the critical ones first and tracks who was pushed', async () => {
    const critical = { ...finding('b'), severity: DiagnosisSeverity.critical };
    await sync([finding('a'), critical], T0);
    const rows = await active();
    expect(rows[0]?.subject).toBe('b');
    const pending = await db.withTenant(tenantId, (tx) => unnotifiedDiagnoses(tx));
    expect(pending).toHaveLength(2);
    await db.withTenant(tenantId, (tx) =>
      markNotified(
        tx,
        pending.map((r) => r.id),
        T1,
      ),
    );
    expect(await db.withTenant(tenantId, (tx) => unnotifiedDiagnoses(tx))).toHaveLength(0);
  });

  it('stores a self-repaired finding already closed and never pushed', async () => {
    await db.withTenant(tenantId, (tx) =>
      recordResolved(tx, { tenantId, finding: finding('event_missing:y'), now: T0 }),
    );
    expect(await active()).toHaveLength(0);
    expect(await db.withTenant(tenantId, (tx) => unnotifiedDiagnoses(tx))).toHaveLength(0);
  });
});

describe('operatorDiagnoses (RN-35)', () => {
  it('lists kinds and counts per tenant, with no detail, subject or content', async () => {
    const withNote = { ...finding('reservar'), detail: { failed: 1, note: SECRET_NOTE } };
    await sync([withNote, finding('cancelar')], T0);
    const mine = (await operatorDiagnoses(db)).filter((row) => row.tenantId === tenantId);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: DiagnosisKind.tool_errors, count: 2 });
    expect(JSON.stringify(mine)).not.toContain(SECRET_NOTE);
    expect(Object.keys(mine[0] ?? {}).sort((a, b) => a.localeCompare(b))).toEqual(
      ['count', 'firstSeenAt', 'kind', 'lastSeenAt', 'severity', 'tenantId', 'tenantName'].sort(
        (a, b) => a.localeCompare(b),
      ),
    );
  });
});

describe('tool calls', () => {
  it('records outcomes per tenant and prunes the old ones', async () => {
    const base = { tenantId, tool: 'reservar', outcome: ToolOutcome.failed };
    await recordToolCall(db, { ...base, errorCode: 'boom' });
    const now = new Date();
    const old = new Date(now.getTime() - (TOOL_CALL_RETENTION_DAYS + 1) * 86_400_000);
    await db.withTenant(tenantId, (tx) =>
      tx.toolCall.create({ data: { ...base, createdAt: old } }),
    );
    await pruneToolCalls(db, { tenantId, now });
    const rows = await db.withTenant(tenantId, (tx) => tx.toolCall.findMany());
    expect(rows).toHaveLength(1);
    expect(await db.withTenant(otherId, (tx) => tx.toolCall.count())).toBe(0);
  });
});
