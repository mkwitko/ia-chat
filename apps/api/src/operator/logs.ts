import type { Db } from '@app/db';
import * as z from 'zod';
import { OPERATOR_ENTITY, OperatorAction } from './grants.ts';

// H-168: the operator's records on their own screen: what operators did (audit rows of each
// tenant) and what the platform flagged (ops events), filtered and paginated. Ids, codes and the
// operator's own reasons; never message content (RN-38).

export const LOG_PAGE_SIZE = 20;
/** Same cap as the clients list. ponytail: one short transaction per client; a SQL view when hundreds. */
const MAX_TENANTS = 50;
const OPERATOR_ACTOR = 'operator';
const MAX_TYPE_LENGTH = 60;
const MAX_PAGE = 1000;
const OPERATOR_TYPES: readonly string[] = Object.values(OperatorAction);

export const logQuerySchema = z
  .object({
    tenantId: z.uuid().optional(),
    /** An `OperatorAction` value, or the name of an ops event; empty = every type. */
    type: z.string().trim().min(1).max(MAX_TYPE_LENGTH).optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
  })
  .strict();
export type LogQuery = z.infer<typeof logQuerySchema>;

export const LogSource = { operator: 'operator', event: 'event' } as const;
type LogSource = (typeof LogSource)[keyof typeof LogSource];

export interface LogEntry {
  id: string;
  at: string;
  source: LogSource;
  type: string;
  tenantId: string | null;
  tenantName: string | null;
  actorEmail: string | null;
  details: Record<string, unknown>;
}

export interface LogPage {
  items: LogEntry[];
  page: number;
  hasMore: boolean;
}

const rangeOf = (query: LogQuery) => ({
  ...(query.from ? { gte: new Date(query.from) } : {}),
  ...(query.to ? { lte: new Date(query.to) } : {}),
});

const detailsSchema = z.record(z.string(), z.unknown());

async function operatorRows(db: Db, query: LogQuery, take: number) {
  if (query.type && !OPERATOR_TYPES.includes(query.type)) return [];
  const tenants = await db.client.tenant.findMany({
    ...(query.tenantId ? { where: { id: query.tenantId } } : {}),
    select: { id: true },
    orderBy: { createdAt: 'desc' },
    take: MAX_TENANTS,
  });
  const rows = [];
  // One at a time: a parallel burst would starve the connection pool.
  for (const tenant of tenants) {
    rows.push(
      ...(await db.withTenant(tenant.id, (tx) =>
        tx.auditLog.findMany({
          where: {
            actorType: OPERATOR_ACTOR,
            entity: OPERATOR_ENTITY,
            ...(query.type ? { action: query.type } : {}),
            createdAt: rangeOf(query),
          },
          orderBy: { createdAt: 'desc' },
          take,
        }),
      )),
    );
  }
  return rows;
}

async function eventRows(db: Db, query: LogQuery, take: number) {
  if (query.type && OPERATOR_TYPES.includes(query.type)) return [];
  return db.client.opsEvent.findMany({
    where: {
      ...(query.tenantId ? { tenantId: query.tenantId } : {}),
      ...(query.type ? { event: query.type } : {}),
      createdAt: rangeOf(query),
    },
    orderBy: { createdAt: 'desc' },
    take,
  });
}

type Draft = Omit<LogEntry, 'tenantName' | 'actorEmail'> & { actorId: string | null };

type AuditRow = Awaited<ReturnType<typeof operatorRows>>[number];
type EventRow = Awaited<ReturnType<typeof eventRows>>[number];

const fromAudit = (row: AuditRow): Draft => ({
  id: row.id,
  at: row.createdAt.toISOString(),
  source: LogSource.operator,
  type: row.action,
  tenantId: row.tenantId,
  actorId: row.actorId,
  details: detailsSchema.safeParse(row.after).data ?? {},
});

function fromEvent(row: EventRow): Draft {
  const { code, queue, jobId, conversationId, turnId } = row;
  const details = Object.entries({ code, queue, jobId, conversationId, turnId }).filter(
    ([, value]) => value,
  );
  return {
    id: row.id,
    at: row.createdAt.toISOString(),
    source: LogSource.event,
    type: row.event,
    tenantId: row.tenantId,
    actorId: null,
    details: Object.fromEntries(details),
  };
}

const idsOf = (drafts: Draft[], pick: (d: Draft) => string | null) =>
  drafts.flatMap((d) => pick(d) ?? []);

export async function readLogs(db: Db, query: LogQuery): Promise<LogPage> {
  // Each source gives its newest `page * size + 1`; the merge then slices the wanted page.
  const take = query.page * LOG_PAGE_SIZE + 1;
  const [audits, events] = await Promise.all([
    operatorRows(db, query, take),
    eventRows(db, query, take),
  ]);
  const merged = [...audits.map(fromAudit), ...events.map(fromEvent)].toSorted((a, b) =>
    b.at.localeCompare(a.at),
  );
  const start = (query.page - 1) * LOG_PAGE_SIZE;
  const slice = merged.slice(start, start + LOG_PAGE_SIZE);
  const [tenants, users] = await Promise.all([
    db.client.tenant.findMany({
      where: { id: { in: idsOf(slice, (d) => d.tenantId) } },
      select: { id: true, name: true },
    }),
    db.client.user.findMany({
      where: { id: { in: idsOf(slice, (d) => d.actorId) } },
      select: { id: true, email: true },
    }),
  ]);
  const items = slice.map(({ actorId, ...draft }): LogEntry => ({
    ...draft,
    tenantName: tenants.find((t) => t.id === draft.tenantId)?.name ?? null,
    actorEmail: users.find((u) => u.id === actorId)?.email ?? null,
  }));
  return { items, page: query.page, hasMore: merged.length > start + LOG_PAGE_SIZE };
}
