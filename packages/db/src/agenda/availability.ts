import {
  LateMove,
  MINUTES_PER_DAY,
  MS_PER_MINUTE,
  ONE_PERSON,
  availableSlots,
  type AvailabilityRule,
  localParts,
  busyOutsideOwn,
  parseBusinessProfile,
  type Interval,
  type NearSlot,
  zonedToUtc,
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
  /** H-292: the clinic's own notice to move a visit; undefined: the cancellation's. */
  rescheduleNoticeMinutes: number | undefined;
  /** H-301: moves asked for after that notice. */
  lateMove: LateMove;
  locationId: string | null;
}

/** The tenant's agenda settings; a tenant without a professional has no agenda. */
export async function loadScope(tx: Tx): Promise<AgendaScope> {
  const professional = await tx.professional.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!professional) throw new AgendaFailure(AgendaError.noProfessional);
  // `tenants` has no RLS: the row is picked by the (RLS-filtered) professional's tenant, never "the first".
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: professional.tenantId } });
  const location = await tx.location.findFirst({ orderBy: { createdAt: 'asc' } });
  const { rescheduleNoticeMinutes, lateMove = LateMove.no } = parseBusinessProfile(
    tenant.businessProfile,
  );
  return {
    timezone: tenant.timezone,
    cancelNoticeMinutes: tenant.cancelNoticeMinutes,
    rescheduleNoticeMinutes,
    lateMove,
    locationId: location?.id ?? null,
  };
}

const minuteOf = (time: Date): number =>
  time.getUTCHours() * MINUTES_PER_HOUR + time.getUTCMinutes();

/** H-292: the visit being moved; it does not block the times it frees. */
export interface MovingVisit {
  id: string;
  professionalId: string;
  startsAt: Date;
  endsAt: Date;
}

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
  /** H-274: the assistant is offering: apply the tenant's "beside the visits booked" setting. */
  nearVisits?: boolean | undefined;
  moving?: MovingVisit | undefined;
}

/** H-274: today's earlier visits count too: a day already under way is not an empty one. */
const dayStart = (from: Date, timezone: string): Date =>
  zonedToUtc(localParts(from, timezone), 0, timezone);

/** Reads the inputs of `availableSlots` for one professional. */
export async function slotsIn(tx: Tx, window: SlotWindow): Promise<NearSlot[]> {
  const { professionalId, from, to, calendar, forContactId, nearVisits, moving, ...query } = window;
  const since = nearVisits ? dayStart(from, window.timezone) : from;
  const longest = window.durationMinutes * (window.people ?? ONE_PERSON) * MS_PER_MINUTE;
  const end = new Date(to.getTime() + longest);
  const [rules, timeOffs, booked, externalBusy, held, exceptions, settings] = await Promise.all([
    tx.availabilityRule.findMany({ where: { professionalId } }),
    tx.timeOff.findMany({ where: { professionalId, startsAt: { lt: to }, endsAt: { gt: from } } }),
    tx.appointment.findMany({
      where: {
        professionalId,
        status: NOT_CANCELLED,
        ...(moving ? { id: { not: moving.id } } : {}),
        startsAt: { lt: new Date(to.getTime() + longest) },
        endsAt: { gt: since },
      },
    }),
    externalBusyOf(calendar?.(professionalId), { from: since, to: end }),
    forContactId
      ? heldSlots(tx, { from, to: end, now: window.now, exceptContactId: forContactId })
      : [],
    loadExceptions(tx, { professionalId, from, to }),
    slotSettingsOf(tx, professionalId),
  ]);
  return availableSlots({
    rules: rules.map(toRule),
    timeOffs: [
      ...timeOffs.map(spanOf),
      ...held.map(({ start, end: until }) => ({ start, end: until })),
    ],
    appointments: booked.map(spanOf),
    externalBusy: withoutMoving(externalBusy, window),
    ...exceptions,
    startStepMinutes: settings.slotStartStepMinutes,
    nearVisits: nearVisits && settings.offerNearVisits,
    from,
    to,
    ...query,
  });
}

/** The visit's own Google event comes back as busy time too. */
// ponytail: a private event on top of the visit is freed with it; per-event reads if it happens.
const withoutMoving = (busy: Interval[], { moving, professionalId }: SlotWindow): Interval[] =>
  moving?.professionalId === professionalId ? busyOutsideOwn(busy, [spanOf(moving)]) : busy;

const spanOf = ({ startsAt, endsAt }: { startsAt: Date; endsAt: Date }) => ({
  start: startsAt,
  end: endsAt,
});

const DEFAULTS = { slotStartStepMinutes: 0, offerNearVisits: false };

/** H-226 (start step, 0 = follow the service duration) and H-274, of the professional's tenant. */
async function slotSettingsOf(tx: Tx, professionalId: string): Promise<typeof DEFAULTS> {
  const found = await tx.professional.findUnique({
    where: { id: professionalId },
    select: { tenant: { select: { slotStartStepMinutes: true, offerNearVisits: true } } },
  });
  return found?.tenant ?? DEFAULTS;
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
