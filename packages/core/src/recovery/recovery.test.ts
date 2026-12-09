import { describe, expect, it } from 'vitest';
import { JourneyStage } from '../journey/journey.ts';
import {
  RECOVERY_REASONS,
  RecoveryReason,
  Setback,
  hasTimeOrPrice,
  recoveryReasonOf,
  type RecoverySignals,
} from './recovery.ts';
import { RECOVERY_DEFAULT_TEXTS, RecoveryTemplateDrafts } from './texts.ts';

// JOR-05 (H-130): the reason comes from the journey stage and the agenda, never from a model.

const S = JourneyStage;
const R = RecoveryReason;
const base: RecoverySignals = {
  stage: null,
  setback: null,
  packageFinished: false,
  bookedAhead: false,
};
const reason = (signals: Partial<RecoverySignals>) => recoveryReasonOf({ ...base, ...signals });

describe('recoveryReasonOf', () => {
  it.each([
    [S.interest, R.askedPrice],
    [S.slotsOffered, R.slotsNotChosen],
    [S.bookingStarted, R.bookingUnfinished],
  ])('stage %s -> %s', (stage, expected) => {
    expect(reason({ stage })).toBe(expected);
  });

  it.each([
    [Setback.cancelled, R.cancelled],
    [Setback.noShow, R.noShow],
  ])('back to service clarified by %s -> %s', (setback, expected) => {
    expect(reason({ stage: S.serviceClarified, setback })).toBe(expected);
  });

  it('a finished package after a visit', () => {
    expect(reason({ stage: S.attended, packageFinished: true })).toBe(R.packageFinished);
    expect(reason({ stage: S.followUp, packageFinished: true })).toBe(R.packageFinished);
    expect(reason({ stage: S.attended })).toBeNull();
  });

  it.each([null, S.newContact, S.booked, S.confirmed])('no reason at stage %s', (stage) => {
    expect(reason({ stage })).toBeNull();
  });

  it('a live booking ahead: nothing to recover', () => {
    expect(reason({ stage: S.slotsOffered, bookedAhead: true })).toBeNull();
    expect(reason({ stage: S.attended, packageFinished: true, bookedAhead: true })).toBeNull();
  });
});

describe('no time or price in the proactive text', () => {
  it.each(['Temos às 14h', 'às 9h30', 'amanhã 10:00', 'Fica R$ 150', 'só 150 reais'])(
    'refused: %s',
    (text) => {
      expect(hasTimeOrPrice(text)).toBe(true);
    },
  );

  it.each(['Oi! Quer marcar?', 'Faltou pouco para fechar o seu horário.', 'Volte em 2 semanas'])(
    'accepted: %s',
    (text) => {
      expect(hasTimeOrPrice(text)).toBe(false);
    },
  );

  it('every suggested text and template draft passes, one per reason', () => {
    for (const key of RECOVERY_REASONS) {
      expect(hasTimeOrPrice(RECOVERY_DEFAULT_TEXTS[key])).toBe(false);
      expect(RecoveryTemplateDrafts[key].name).toMatch(/^retomada_/);
    }
  });
});
