import { AvailabilityExceptionKind } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { validWindows } from './availability-routes.ts';
import {
  daySchema,
  endMinuteOfColumn,
  minuteOfColumn,
  minutesOf,
  professionalOf,
  professionalQuery,
  timeOf,
  timeSchema,
} from './schemas.ts';

// Spec 05, "Dias sob consulta e horários por data": the weekdays and dates the professional
// arranges case by case, and the hours of single dates. The set is saved whole, like the weekly
// hours; past dates are not listed.

const PATH = '/api/availability/exceptions';
const ENTITY = 'availability_exceptions';
const LAST_WEEKDAY = 6;
const MAX_DATES = 120;
const MAX_WINDOWS_PER_DATE = 4;
const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_DAY = 1_440;
const ANY_WEEKDAY = 0;

const windowSchema = z.object({ start: timeSchema, end: timeSchema });
const overrideSchema = z.object({
  date: daySchema,
  windows: z.array(windowSchema).min(1).max(MAX_WINDOWS_PER_DATE),
});

const putSchema = z
  .object({
    professionalId: z.uuid().optional(),
    weekdays: z.array(z.int().min(0).max(LAST_WEEKDAY)).max(LAST_WEEKDAY + 1),
    dates: z.array(daySchema).max(MAX_DATES),
    overrides: z.array(overrideSchema).max(MAX_DATES),
  })
  .strict()
  .refine((body) =>
    body.overrides.every((one) =>
      validWindows(one.windows.map((window) => ({ weekday: ANY_WEEKDAY, ...window }))),
    ),
  )
  // A date is on request or has its own hours, not both.
  .refine((body) => !body.overrides.some((one) => body.dates.includes(one.date)));

export function registerExceptionRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.agendaRead) }, readExceptions);
  app.put(PATH, { preHandler: requireTenant(Permission.agendaManage) }, replaceExceptions);
}

const dayOf = (date: Date) => date.toISOString().slice(0, 'YYYY-MM-DD'.length);
const at = (minute: number) => new Date(minute * MS_PER_MINUTE);
const dateAt = (day: string) => new Date(`${day}T00:00:00Z`);

function readExceptions(request: FastifyRequest, reply: FastifyReply) {
  const query = professionalQuery.safeParse(request.query);
  if (!query.success) return notFound(reply);
  return tenantOf(request).withTenant(async (tx) => {
    const professional = await professionalOf(tx, query.data.professionalId);
    if (!professional) return notFound(reply);
    const rows = await tx.availabilityException.findMany({
      where: {
        professionalId: professional.id,
        OR: [{ onDate: null }, { onDate: { gte: new Date(Date.now() - MS_PER_DAY) } }],
      },
      orderBy: [{ onDate: 'asc' }, { startTime: 'asc' }],
    });
    return { professionalId: professional.id, ...shapeOf(rows) };
  });
}

interface Row {
  kind: AvailabilityExceptionKind;
  weekday: number | null;
  onDate: Date | null;
  startTime: Date | null;
  endTime: Date | null;
}

/** Rows to the panel's shape: weekdays, dates on request, hours grouped by date. */
function shapeOf(rows: readonly Row[]) {
  const onRequest = rows.filter((row) => row.kind === AvailabilityExceptionKind.on_request);
  const overrides = new Map<string, { start: string; end: string }[]>();
  for (const row of rows) {
    if (row.kind !== AvailabilityExceptionKind.hours || !row.onDate) continue;
    if (!row.startTime || !row.endTime) continue;
    const day = dayOf(row.onDate);
    const window = {
      start: timeOf(minuteOfColumn(row.startTime)),
      end: timeOf(endMinuteOfColumn(row.endTime)),
    };
    overrides.set(day, [...(overrides.get(day) ?? []), window]);
  }
  return {
    weekdays: onRequest.flatMap((row) => (row.weekday === null ? [] : [row.weekday])),
    dates: onRequest.flatMap((row) => (row.onDate ? [dayOf(row.onDate)] : [])),
    overrides: [...overrides].map(([date, windows]) => ({ date, windows })),
  };
}

type Body = z.infer<typeof putSchema>;

/** The rows of the saved set: on-request weekdays and dates, then the windows of each date. */
function rowsOf(body: Body, base: { tenantId: string; professionalId: string }) {
  const onRequest = { ...base, kind: AvailabilityExceptionKind.on_request };
  const hours = { ...base, kind: AvailabilityExceptionKind.hours };
  return [
    ...body.weekdays.map((weekday) => ({ ...onRequest, weekday })),
    ...body.dates.map((date) => ({ ...onRequest, onDate: dateAt(date) })),
    ...body.overrides.flatMap((one) =>
      one.windows.map((window) => ({
        ...hours,
        onDate: dateAt(one.date),
        startTime: at(minutesOf(window.start)),
        endTime: at(minutesOf(window.end) % MINUTES_PER_DAY),
      })),
    ),
  ];
}

async function replaceExceptions(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, putSchema);
  if (!input) return reply;
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    const professional = await professionalOf(tx, body.professionalId);
    if (!professional) return notFound(reply);
    const base = { tenantId: tenant.tenantId, professionalId: professional.id };
    await tx.availabilityException.deleteMany({ where: { professionalId: professional.id } });
    await tx.availabilityException.createMany({ data: rowsOf(body, base) });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: professional.id,
      action: AuditAction.update,
      after: {
        weekdays: body.weekdays.length,
        dates: body.dates.length,
        overrides: body.overrides.length,
      },
    });
    return { weekdays: body.weekdays, dates: body.dates, overrides: body.overrides };
  });
}
