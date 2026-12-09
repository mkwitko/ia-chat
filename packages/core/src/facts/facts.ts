import * as z from 'zod';
import { DayPeriod } from '../agenda/spread.ts';
import { MS_PER_DAY } from '../agenda/zoned.ts';

// JOR-03 (H-127): the patient's operational memory. A closed list of kinds, each with an
// enumerated value (a period, weekdays or a service id), never free text and never health data.
// What the patient said lasts 180 days; what the professional set never expires and wins.

/** Same names as the Prisma enum `ContactFactKind`. */
export const FactKind = {
  preferredPeriod: 'preferred_period',
  preferredWeekdays: 'preferred_weekdays',
  serviceInterest: 'service_interest',
} as const;
export type FactKind = (typeof FactKind)[keyof typeof FactKind];

/** Same names as the Prisma enum `FactSource`. */
export const FactSource = {
  patient: 'patient',
  professional: 'professional',
  system: 'system',
} as const;
export type FactSource = (typeof FactSource)[keyof typeof FactSource];

export const PATIENT_FACT_DAYS = 180;
const WEEKDAY_MAX = 6;

export const factValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(FactKind.preferredPeriod), period: z.enum(DayPeriod) }).strict(),
  z
    .object({
      kind: z.literal(FactKind.preferredWeekdays),
      weekdays: z
        .array(z.int().min(0).max(WEEKDAY_MAX))
        .min(1)
        .transform((days) => [...new Set(days)].toSorted((a, b) => a - b)),
    })
    .strict(),
  z.object({ kind: z.literal(FactKind.serviceInterest), serviceId: z.uuid() }).strict(),
]);
export type FactValue = z.infer<typeof factValueSchema>;

/** One row of `contact_facts`, as the code reads it. */
export interface StoredFact {
  kind: FactKind;
  source: FactSource;
  period: DayPeriod | null;
  weekdays: readonly number[];
  serviceId: string | null;
  expiresAt: Date | null;
}

/** When a fact written now stops counting: 180 days for the patient, never otherwise. */
export function expiryOf(source: FactSource, now: Date): Date | null {
  return source === FactSource.patient
    ? new Date(now.getTime() + PATIENT_FACT_DAYS * MS_PER_DAY)
    : null;
}

export const liveFacts = <T extends Pick<StoredFact, 'expiresAt'>>(
  facts: readonly T[],
  now: Date,
) => facts.filter((fact) => fact.expiresAt === null || fact.expiresAt > now);

export interface TimePreferences {
  period: DayPeriod | null;
  weekdays: readonly number[];
  /** True when any part came from what the patient said (not confirmed by the professional). */
  fromPatient: boolean;
}

/** The owner's columns in the file win; the live facts fill what he left empty. */
export function timePreferences(
  owner: { period: DayPeriod | null; weekdays: readonly number[] },
  facts: readonly StoredFact[],
  now: Date,
): TimePreferences {
  const live = liveFacts(facts, now);
  const said = (kind: FactKind) => live.find((fact) => fact.kind === kind);
  const period = owner.period ? undefined : said(FactKind.preferredPeriod);
  const weekdays = owner.weekdays.length > 0 ? undefined : said(FactKind.preferredWeekdays);
  const used = [period, weekdays].filter((fact) => fact !== undefined);
  return {
    period: owner.period ?? period?.period ?? null,
    weekdays: weekdays ? weekdays.weekdays : owner.weekdays,
    fromPatient: used.some((fact) => fact.source === FactSource.patient),
  };
}
