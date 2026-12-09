import { centsIn } from '@app/ai';
import {
  Feature,
  parseBusinessProfile,
  parsePolicy,
  Sensitivity,
  type SetupSnapshot,
  type SnapshotKnowledge,
} from '@app/core';
import { CalendarStatus, ChannelStatus, featureEnabledIn, type Tx } from '@app/db';
import { looksLikeHealth } from './tone-learn/select.ts';

// H-128 (JOR-04): the picture of the setup the pure rules of packages/core read. Everything under
// the caller's RLS; the knowledge answers are read by code (amounts and clock times), never by
// a model, and none of it is logged.

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1_440;
const PAD = 2;
const NO_URGENCY_TERMS: readonly string[] = [];
/**
 * A time of day only after "às", "das" or "até" ("das 8h às 18h", "até as 20h"): "24h antes" or
 * "2h de antecedência" are durations and stay out (conservative: fewer false warnings).
 */
const CLOCK_TIME = /\b(?:[àa]s|das|at[ée])\s+(\d{1,2})(?:[:h](\d{2})?)/gi;
const LAST_HOUR = 23;

const minuteOf = (time: Date) => time.getUTCHours() * MINUTES_PER_HOUR + time.getUTCMinutes();
const pad = (value: number) => String(value).padStart(PAD, '0');

/** "das 8h às 18h30" → ["08:00", "18:30"]. */
export function clockTimesIn(text: string): string[] {
  return [...text.matchAll(CLOCK_TIME)]
    .map(({ 1: hours = '', 2: minutes = '0' }) => ({ hours: Number(hours), minutes: +minutes }))
    .filter(({ hours }) => hours <= LAST_HOUR)
    .map(({ hours, minutes }) => `${pad(hours)}:${pad(minutes)}`);
}

function knowledgeOf(items: readonly { question: string; answer: string | null }[]) {
  return items.flatMap(({ question, answer }): SnapshotKnowledge[] =>
    answer ? [{ question, cents: centsIn(answer), times: clockTimesIn(answer) }] : [],
  );
}

function readRows(tx: Tx, tenantId: string) {
  return Promise.all([
    tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: {
        businessProfile: true,
        cancelNoticeMinutes: true,
        specialtyPolicy: { select: { rules: true } },
      },
    }),
    tx.service.findMany({
      where: { active: true, visibleToPatient: true },
      select: {
        id: true,
        name: true,
        priceCents: true,
        preparation: true,
        cancellationPolicy: true,
      },
    }),
    tx.professional.findMany({ select: { services: { select: { serviceId: true } } } }),
    tx.availabilityRule.findMany({ select: { startTime: true, endTime: true } }),
    tx.knowledgeItem.findMany({
      where: { active: true },
      select: { question: true, answer: true },
    }),
    tx.serviceDiscount.findMany({ where: { active: true } }),
    tx.channel.count({ where: { status: ChannelStatus.connected } }),
    tx.depositSettings.count(),
    tx.calendarIntegration.count({ where: { status: CalendarStatus.needs_reconnect } }),
    featureEnabledIn(tx, tenantId, Feature.sessionPixCharge),
  ]);
}

export async function setupSnapshot(tx: Tx, tenantId: string): Promise<SetupSnapshot> {
  const [tenant, services, team, rules, knowledge, discounts, channels, pixKeys, broken, pixOn] =
    await readRows(tx, tenantId);
  const profile = parseBusinessProfile(tenant.businessProfile);
  // H-45: a professional with no service link performs every service.
  const performers = (serviceId: string) =>
    team.filter(
      (one) => one.services.length === 0 || one.services.some((s) => s.serviceId === serviceId),
    ).length;
  return {
    whatsappConnected: channels > 0,
    hoursSet: rules.length > 0,
    services: services.map((service) => ({
      id: service.id,
      name: service.name,
      priceCents: service.priceCents,
      performers: performers(service.id),
      preparationMentionsHealth: looksLikeHealth(service.preparation ?? '', NO_URGENCY_TERMS),
    })),
    packagesCents: profile.packages.map((item) => item.priceCents),
    discounts,
    cancelNoticeMinutes: tenant.cancelNoticeMinutes,
    writtenPolicy:
      Boolean(profile.cancellationPolicy) || services.some((one) => one.cancellationPolicy),
    knowledge: knowledgeOf(knowledge),
    hours: rules.map((rule) => ({
      startMinute: minuteOf(rule.startTime),
      // A rule that ends at midnight is stored as 00:00.
      endMinute: minuteOf(rule.endTime) || MINUTES_PER_DAY,
    })),
    pixChargeOn: pixOn,
    pixKeySet: pixKeys > 0,
    calendarError: broken > 0,
    healthArea: parsePolicy(tenant.specialtyPolicy?.rules).sensitivity === Sensitivity.health,
  };
}
