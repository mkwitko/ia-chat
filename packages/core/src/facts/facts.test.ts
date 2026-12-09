import { describe, expect, it } from 'vitest';
import { DayPeriod } from '../agenda/spread.ts';
import {
  FactKind,
  FactSource,
  PATIENT_FACT_DAYS,
  expiryOf,
  factValueSchema,
  liveFacts,
  timePreferences,
  type StoredFact,
} from './facts.ts';

// JOR-03 (H-127): closed kinds, enumerated values, origin and validity. Fictitious data.

const NOW = new Date('2027-01-10T12:00:00Z');
const LATER = new Date('2027-03-01T12:00:00Z');
const PAST = new Date('2027-01-01T12:00:00Z');
const SERVICE_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const DAY_MS = 86_400_000;
const NO_OWNER = { period: null, weekdays: [] };

const fact = (over: Partial<StoredFact>): StoredFact => ({
  kind: FactKind.preferredPeriod,
  source: FactSource.patient,
  period: DayPeriod.morning,
  weekdays: [],
  serviceId: null,
  expiresAt: LATER,
  ...over,
});

describe('fact values (H-127)', () => {
  it('accepts one enumerated value per kind', () => {
    for (const value of [
      { kind: FactKind.preferredPeriod, period: DayPeriod.evening },
      { kind: FactKind.preferredWeekdays, weekdays: [5, 1] },
      { kind: FactKind.serviceInterest, serviceId: SERVICE_ID },
    ])
      expect(factValueSchema.safeParse(value).success).toBe(true);
  });

  it('refuses a kind outside the list, free text and extra fields', () => {
    for (const value of [
      { kind: 'health_note', text: 'dor nas costas' },
      { kind: FactKind.preferredPeriod, period: 'depois do almoço' },
      { kind: FactKind.serviceInterest, serviceId: 'ajuste' },
      { kind: FactKind.preferredWeekdays, weekdays: [7] },
      { kind: FactKind.preferredWeekdays, weekdays: [] },
      { kind: FactKind.preferredPeriod, period: DayPeriod.morning, note: 'qualquer coisa' },
    ])
      expect(factValueSchema.safeParse(value).success).toBe(false);
  });

  it('sorts and dedupes the weekdays', () => {
    const parsed = factValueSchema.parse({ kind: FactKind.preferredWeekdays, weekdays: [5, 1, 5] });
    expect(parsed).toEqual({ kind: FactKind.preferredWeekdays, weekdays: [1, 5] });
  });
});

describe('validity', () => {
  it('a patient fact lasts 180 days; the professional one never expires', () => {
    const expires = expiryOf(FactSource.patient, NOW);
    expect((expires?.getTime() ?? 0) - NOW.getTime()).toBe(PATIENT_FACT_DAYS * DAY_MS);
    expect(expiryOf(FactSource.professional, NOW)).toBeNull();
  });

  it('an expired fact is ignored', () => {
    const facts = [fact({ expiresAt: PAST }), fact({ kind: FactKind.serviceInterest })];
    expect(liveFacts(facts, NOW).map((one) => one.kind)).toEqual([FactKind.serviceInterest]);
  });
});

describe('time preferences', () => {
  it('the owner set in the file wins over what the patient said', () => {
    const facts = [fact({}), fact({ kind: FactKind.preferredWeekdays, weekdays: [2] })];
    expect(timePreferences({ period: DayPeriod.evening, weekdays: [4] }, facts, NOW)).toEqual({
      period: DayPeriod.evening,
      weekdays: [4],
      fromPatient: false,
    });
  });

  it('without the owner, the live patient facts fill in', () => {
    const facts = [fact({}), fact({ kind: FactKind.preferredWeekdays, weekdays: [2] })];
    expect(timePreferences(NO_OWNER, facts, NOW)).toEqual({
      period: DayPeriod.morning,
      weekdays: [2],
      fromPatient: true,
    });
  });

  it('an expired fact does not count', () => {
    expect(timePreferences(NO_OWNER, [fact({ expiresAt: PAST })], NOW)).toEqual({
      period: null,
      weekdays: [],
      fromPatient: false,
    });
  });

  it('a fact the professional confirmed counts as his', () => {
    const facts = [fact({ source: FactSource.professional, expiresAt: null })];
    expect(timePreferences(NO_OWNER, facts, NOW).fromPatient).toBe(false);
  });
});
