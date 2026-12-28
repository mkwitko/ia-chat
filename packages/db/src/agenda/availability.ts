import {
  MINUTES_PER_DAY,
  MS_PER_MINUTE,
  ONE_PERSON,
  availableSlots,
  type AvailabilityRule,
  type Interval,
} from '@app/core';
import { AppointmentStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import { externalBusyOf, type Calendars } from '../calendar/link.ts';
import { AgendaFailure, AgendaError } from './types.ts';
import { heldSlots } from './holds.ts';
import { loadExceptions } from './exceptions.ts';

const MINUTES_PER_HOUR = 60;
const NOT_CANCELLED = { not: AppointmentStatus.cancelled };

export interface AgendaScope {
  timezone: string;
  cancelNoticeMinutes: number;
  locationId: string | null;
}

/** The tenant's agenda settings; a tenant without a professional has no agenda. */
export async function loadScope(tx: Tx): Promise<AgendaScope> {
  const professional = await tx.professional.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!professional) throw new AgendaFailure(AgendaError.noProfessional);
  // `tenants` has no RLS: the row is picked by the (RLS-filtered) professional's tenant, never "the first".
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: professional.tenantId } });
  const location = await tx.location.findFirst({ orderBy: { createdAt: 'asc' } });
  return {
    timezone: tenant.timezone,
    cancelNoticeMinutes: tenant.cancelNoticeMinutes,
    locationId: location?.id ?? null,
  };
}

const minuteOf = (time: Date): number =>
  time.getUTCHours() * MINUTES_PER_HOUR + time.getUTCMinutes();

export interface SlotWindow {
  professionalId: string;
  timezone: string;
  durationMinutes: number;
  /** H-273: consecutive visits from the same start; absent: one. */
  people?: number | undefined;
  from: Date;
  to: Date;
  now: Date;
  /** The connected calendars: the professional's busy time is subtracted (E-21, H-45). */
  calendar?: Calendars | undefined;
  /**
   * H-131: the contact asking (assistant, booking link). A waitlist offer open for someone else
   * holds its slot. Absent (panel): nothing is held here; booking warns instead.
   */
  forContactId?: string | undefined;
}

/** Reads the inputs of `availableSlots` for one professional. */
export async function slotsIn(tx: Tx, window: SlotWindow): Promise<Interval[]> {
  const { professionalId, from, to, calendar, forContactId, ...query } = window;
  const longest = window.durationMinutes * (window.people ?? ONE_PERSON) * MS_PER_MINUTE;
  const end = new Date(to.getTime() + longest);
  const [rules, timeOffs, booked, externalBusy, held, exceptions, step] = await Promise.all([
    tx.availabilityRule.findMany({ where: { professionalId } }),
    tx.timeOff.findMany({ where: { professionalId, startsAt: { lt: to }, endsAt: { gt: from } } }),
    tx.appointment.findMany({
      where: {
        professionalId,
        status: NOT_CANCELLED,
        startsAt: { lt: new Date(to.getTime() + longest) },
        endsAt: { gt: from },
      },
    }),
    externalBusyOf(calendar?.(professionalId), { from, to: end }),
    forContactId
      ? heldSlots(tx, { from, to: end, now: window.now, exceptContactId: forContactId })
      : [],
    loadExceptions(tx, { professionalId, from, to }),
    startStepOf(tx, professionalId),
  ]);
  return availableSlots({
    rules: rules.map(toRule),
    timeOffs: timeOffs.map((off) => ({ start: off.startsAt, end: off.endsAt })),
    appointments: [
      ...booked.map((one) => ({ start: one.startsAt, end: one.endsAt })),
      ...held.map(({ start, end: until }) => ({ start, end: until })),
    ],
    externalBusy,
    ...exceptions,
    startStepMinutes: step,
    from,
    to,
    ...query,
  });
}

/** H-226: the tenant's start step (0 = follow the service duration). */
async function startStepOf(tx: Tx, professionalId: string): Promise<number> {
  const found = await tx.professional.findUnique({
    where: { id: professionalId },
    select: { tenant: { select: { slotStartStepMinutes: true } } },
  });
  return found?.tenant.slotStartStepMinutes ?? 0;
}

function toRule(rule: {
  weekday: number;
  startTime: Date;
  endTime: Date;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}): AvailabilityRule {
  return {
    weekday: rule.weekday,
    startMinute: minuteOf(rule.startTime),
    endMinute: minuteOf(rule.endTime) || MINUTES_PER_DAY,
    slotIntervalMinutes: rule.slotIntervalMinutes,
    minNoticeMinutes: rule.minNoticeMinutes,
    maxAdvanceDays: rule.maxAdvanceDays,
  };
}
