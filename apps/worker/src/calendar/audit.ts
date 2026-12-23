import { eventIdFor, MS_PER_DAY, type ListedEvent } from '@app/core';
import {
  DiagnosisKind,
  DiagnosisSeverity,
  recordResolved,
  restoreEvent,
  seenBefore,
  syncDiagnoses,
  TenantStatus,
  type CalendarResolver,
  type Calendars,
  type Db,
  type Finding,
} from '@app/db';
import { AlertEvent, type Alert } from '@app/observability';
import { notifyOpened } from '../diagnosis/notice.ts';
import { MS_PER_HOUR } from '../diagnosis/thresholds.ts';
import type { Deliver } from '../notify/push.ts';
import { FOLLOWED, followMove } from './follow-move.ts';
import { Divergence, eventIdOf, findDivergences, type AuditAppointment } from './divergence.ts';

// H-176: every hour, the future appointments of each tenant with Google on are compared with the
// events we created (E-21). A divergence is stored for the professional to see and fix: a booking
// is never changed here, except when the professional moved our event in Google (H-225): the
// appointment follows. The other repair is putting back an event that disappeared, when the
// appointment is ours, still live and its time is still free, and only once per appointment.

export const AUDIT_HORIZON_DAYS = 30;
/** H-236: an event moved to a time that already passed is still there, not missing. */
const EVENT_LOOKBACK_DAYS = 7;
/** More than this in one tenant's horizon is read in part, never in a rush. */
export const MAX_AUDITED = 500;
/** A divergence on an appointment starting within this many hours is critical. */
export const URGENT_HOURS = 24;
const RECREATED = 'recreated';

export interface CalendarAuditDeps {
  db: Db;
  resolver: CalendarResolver;
  deliver: Deliver;
  alert: Alert;
  /** Tests and one-off runs: only this tenant. */
  onlyTenantId?: string;
}

export interface CalendarAuditResult {
  tenants: number;
  divergences: number;
  repaired: number;
  /** Tenants whose calendar could not be read whole: left exactly as they were. */
  skipped: number;
}

interface Row extends AuditAppointment {
  professionalId: string;
}

interface Divergent {
  code: Divergence;
  row: Row;
  /** What Google lists under our event id, if anything. */
  event: ListedEvent | undefined;
}

type Outcome = Pick<CalendarAuditResult, 'divergences' | 'repaired'>;

const horizonEnd = (now: Date): Date => new Date(now.getTime() + AUDIT_HORIZON_DAYS * MS_PER_DAY);

function listAppointments(db: Db, tenantId: string, now: Date): Promise<Row[]> {
  return db.withTenant(tenantId, (tx) =>
    tx.appointment.findMany({
      where: { startsAt: { gte: now, lt: horizonEnd(now) } },
      select: {
        id: true,
        professionalId: true,
        startsAt: true,
        endsAt: true,
        status: true,
        calendarSync: true,
        googleEventId: true,
      },
      orderBy: { startsAt: 'asc' },
      take: MAX_AUDITED,
    }),
  );
}

/**
 * The events of every professional who has a calendar (one without Google has nothing to compare).
 * Null when one of those calendars cannot be read whole: a part-read would look like lost events.
 */
async function readEvents(
  calendars: Calendars,
  { rows, now }: { rows: Row[]; now: Date },
): Promise<Map<string, ListedEvent[]> | null> {
  const events = new Map<string, ListedEvent[]>();
  for (const professionalId of new Set(rows.map((row) => row.professionalId))) {
    const link = calendars(professionalId);
    if (!link) continue;
    if (!link.provider.listEvents) return null;
    try {
      const from = new Date(now.getTime() - EVENT_LOOKBACK_DAYS * MS_PER_DAY);
      const range = { calendarId: link.calendarId, from, to: horizonEnd(now) };
      events.set(professionalId, await link.provider.listEvents(range));
    } catch (error) {
      await link.onFailure(error);
      return null;
    }
  }
  return events;
}

function divergencesOf(rows: Row[], events: Map<string, ListedEvent[]>): Divergent[] {
  return [...events].flatMap(([professionalId, listed]) => {
    const own = rows.filter((row) => row.professionalId === professionalId);
    return findDivergences({ appointments: own, events: listed }).flatMap(
      ({ code, appointmentId }) => {
        const row = own.find((one) => one.id === appointmentId);
        const event = row && listed.find((one) => one.id === eventIdOf(row));
        return row ? [{ code, row, event }] : [];
      },
    );
  });
}

function findingOf({ code, row }: Divergent, now: Date): Finding {
  const soon = row.startsAt.getTime() - now.getTime() < URGENT_HOURS * MS_PER_HOUR;
  return {
    kind: DiagnosisKind.calendar_divergence,
    subject: `${code}:${row.id}`,
    severity: soon ? DiagnosisSeverity.critical : DiagnosisSeverity.warning,
    detail: { code, appointmentId: row.id, startsAt: row.startsAt.toISOString() },
  };
}

interface Scope {
  tenantId: string;
  now: Date;
}

interface RepairInput extends Scope {
  /** Appointments whose time is taken by someone else's event: not free. */
  busy: ReadonlySet<string>;
}

/** The one repair: an event that is gone, for an appointment that is ours, live and still free. */
async function repair(
  deps: { db: Db; calendars: Calendars },
  found: Divergent,
  { tenantId, now, busy }: RepairInput,
): Promise<boolean> {
  const { row, event } = found;
  const ours = row.googleEventId === eventIdFor(row.id);
  if (found.code !== Divergence.eventMissing || !ours || busy.has(row.id)) return false;
  // Once: if we put it back before and it is gone again, someone removed it on purpose.
  const tried = await deps.db.withTenant(tenantId, (tx) => seenBefore(tx, findingOf(found, now)));
  if (tried) return false;
  const target = { tenantId, appointmentId: row.id };
  return restoreEvent(deps.db, deps.calendars, { target, deleted: event?.cancelled === true });
}

async function reconcile(
  deps: CalendarAuditDeps & { calendars: Calendars },
  { tenantId, now, rows, events }: Scope & { rows: Row[]; events: Map<string, ListedEvent[]> },
): Promise<Outcome> {
  const { db } = deps;
  const divergent = divergencesOf(rows, events);
  const busy = new Set(
    divergent.filter((one) => one.code === Divergence.doubleBooked).map((one) => one.row.id),
  );
  const open: Finding[] = [];
  let repaired = 0;
  for (const found of divergent) {
    const finding = findingOf(found, now);
    const action = (await followMove(db, found, { tenantId, now }))
      ? FOLLOWED
      : (await repair(deps, found, { tenantId, now, busy })) && RECREATED;
    if (action) {
      repaired += 1;
      const stored = { ...finding, detail: { ...finding.detail, action } };
      await db.withTenant(tenantId, (tx) => recordResolved(tx, { tenantId, finding: stored, now }));
    } else open.push(finding);
  }
  await store(deps, { tenantId, now, findings: open });
  return { divergences: open.length, repaired };
}

async function store(
  deps: CalendarAuditDeps,
  { tenantId, now, findings }: Scope & { findings: Finding[] },
): Promise<void> {
  const kinds = [DiagnosisKind.calendar_divergence];
  await deps.db.withTenant(tenantId, (tx) => syncDiagnoses(tx, { tenantId, kinds, findings, now }));
  await notifyOpened(deps, { tenantId, now });
}

/** Null: the calendar could not be read whole, so nothing is stored and nothing is resolved. */
async function auditTenant(
  deps: CalendarAuditDeps,
  { tenantId, now }: Scope,
): Promise<Outcome | null> {
  const calendars = await deps.resolver(tenantId);
  if (!calendars) {
    // No Google on any more: what was open is moot.
    await store(deps, { tenantId, now, findings: [] });
    return { divergences: 0, repaired: 0 };
  }
  const rows = await listAppointments(deps.db, tenantId, now);
  const events = await readEvents(calendars, { rows, now });
  if (!events) return null;
  return reconcile({ ...deps, calendars }, { tenantId, now, rows, events });
}

export async function auditCalendars(
  deps: CalendarAuditDeps,
  now: Date = new Date(),
): Promise<CalendarAuditResult> {
  const tenants = await deps.db.client.tenant.findMany({
    where: {
      status: { in: [TenantStatus.trial, TenantStatus.active] },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: { id: true },
  });
  const total = { tenants: tenants.length, divergences: 0, repaired: 0, skipped: 0 };
  for (const { id } of tenants) {
    const done = await auditTenant(deps, { tenantId: id, now }).catch((error: unknown) => {
      deps.alert(AlertEvent.jobFailed, { tenantId: id }, error);
      return null;
    });
    if (!done) total.skipped += 1;
    else {
      total.divergences += done.divergences;
      total.repaired += done.repaired;
    }
  }
  return total;
}
