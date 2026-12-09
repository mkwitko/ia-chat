import { Feature } from '@app/core';
import {
  AppointmentStatus,
  ContactOrigin,
  MIN_SAMPLE,
  activeConversations,
  aiCostMicroUsd,
  leadConversion,
  leadsByStage,
  resolvedByAssistant,
  UNANSWERED_AFTER_HOURS,
  waitingConversations,
  firstResponse,
  featureEnabledIn,
  recoveredMoney,
  valueAttribution,
  tenantFeeCents,
  type Tx,
  withYouConversations,
} from '@app/db';
import { microUsdToCents } from '../operator/overview.ts';
import { Period, periodRange, type Range } from '../period.ts';
import {
  newConversations,
  newConversationsByHeardFrom,
  newConversationsByOrigin,
  recoveredContacts,
  repeatBookings,
} from './results-sql.ts';
import { resultsByProfessional } from './results-professionals.ts';

export interface ResultsInput {
  tenantId: string;
  period: Period;
  now: Date;
}

/**
 * Bookings made, cancellations made, and the attendance marks of appointments held in the period.
 * Metric 8 (M-09): a remarcação (a booking that replaces a cancelled one) counts apart from both.
 */
async function appointmentCounts(tx: Tx, { range, now }: { range: Range; now: Date }) {
  const created = { gte: range.start, lt: range.end };
  const held = { gte: range.start, lt: now < range.end ? now : range.end };
  const [booked, rescheduled, cancelled, attended, noShow, unmarked] = await Promise.all([
    tx.appointment.count({ where: { createdAt: created, rescheduledFromId: null } }),
    tx.appointment.count({ where: { createdAt: created, rescheduledFromId: { not: null } } }),
    tx.appointment.count({
      where: {
        status: AppointmentStatus.cancelled,
        updatedAt: created,
        rescheduledTo: { is: null },
      },
    }),
    tx.appointment.count({ where: { startsAt: created, status: AppointmentStatus.completed } }),
    tx.appointment.count({ where: { startsAt: created, status: AppointmentStatus.no_show } }),
    tx.appointment.count({
      where: {
        startsAt: held,
        status: { in: [AppointmentStatus.scheduled, AppointmentStatus.confirmed] },
      },
    }),
  ]);
  return { counts: { booked, rescheduled, cancelled }, attendance: { attended, noShow, unmarked } };
}

/**
 * Counts and the numerators/denominators of the rates, never a percentage: the screen shows the
 * formula and applies `minSample`. Appointment requests are not measured (nothing records them).
 */
/** H-56: the recovered-money report is Pro; null below it (the screen leaves it out). */
async function recoveredReport(
  tx: Tx,
  {
    tenantId,
    range,
    timezone,
    period,
  }: { tenantId: string; range: Range; timezone: string; period: Period },
) {
  const on = await featureEnabledIn(tx, tenantId, Feature.recoveredReport);
  if (!on) return { recoveredMoney: null, attribution: null };
  const money = await recoveredMoney(tx, { range, timezone });
  // VEN-02: the fee is a monthly figure, compared only with a calendar month's money.
  const feeCents = period === Period.month ? await tenantFeeCents(tx, tenantId) : null;
  // VEN-03 (H-161): the attribution is Pro too and never added to the recovered money.
  return {
    recoveredMoney: { ...money, feeCents },
    attribution: await valueAttribution(tx, { range }),
  };
}

/** Spec 11 metrics 2, 4, 7, 11 and 15 (H-62). Cost per conversation stays a numerator and a base. */
async function pilotMetrics(tx: Tx, { range, now }: { range: Range; now: Date }) {
  const [waiting, resolved, conversion, costMicroUsd, stages] = await Promise.all([
    waitingConversations(tx, now),
    resolvedByAssistant(tx, range),
    leadConversion(tx, range),
    aiCostMicroUsd(tx, range),
    leadsByStage(tx, now),
  ]);
  return {
    waiting: { count: waiting, afterHours: UNANSWERED_AFTER_HOURS },
    resolvedByAssistant: resolved,
    leadConversion: conversion,
    aiCostCents: microUsdToCents(costMicroUsd),
    byStage: stages,
  };
}

const timezoneOf = async (tx: Tx, id: string) =>
  (await tx.tenant.findUniqueOrThrow({ where: { id }, select: { timezone: true } })).timezone;

/** The per-professional table (Clínica) and H-110's "como conheceu" answers. */
async function breakdowns(tx: Tx, range: Range) {
  return {
    byProfessional: await resultsByProfessional(tx, range),
    byHeardFrom: await newConversationsByHeardFrom(tx, range),
  };
}

/** `dataSince` is the first record in the account: results only exist from there on (the baseline note). */
export async function readResults(tx: Tx, { tenantId, period, now }: ResultsInput) {
  const timezone = await timezoneOf(tx, tenantId);
  const range = periodRange(period, now, timezone);
  const [conversations, handedOff, response, recovered, repeat] = await Promise.all([
    activeConversations(tx, range),
    withYouConversations(tx, range),
    firstResponse(tx, range),
    recoveredContacts(tx, range),
    repeatBookings(tx, range),
  ]);
  const [newContacts, origins, appointments, first, money, pilot] = await Promise.all([
    newConversations(tx, range),
    newConversationsByOrigin(tx, range),
    appointmentCounts(tx, { range, now }),
    tx.contact.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    recoveredReport(tx, { tenantId, range, timezone, period }),
    pilotMetrics(tx, { range, now }),
  ]);
  return {
    period,
    range,
    timezone,
    minSample: MIN_SAMPLE,
    dataSince: first?.createdAt ?? null,
    conversations,
    newContacts,
    byOrigin: origins,
    referrals: origins.find((row) => row.origin === ContactOrigin.referral)?.count ?? 0,
    firstResponse: response,
    escalation: { handedOff, total: conversations },
    appointments: appointments.counts,
    attendance: appointments.attendance,
    recovered,
    repeatBookings: repeat,
    ...money,
    ...pilot,
    ...(await breakdowns(tx, range)),
  };
}
