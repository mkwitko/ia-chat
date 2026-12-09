import { describe, expect, it } from 'vitest';
import { asksPrice, JourneyEvent, JourneyStage, nextStage } from './journey.ts';

const S = JourneyStage;
const E = JourneyEvent;

describe('nextStage (H-126)', () => {
  it.each([
    [null, E.patientMessage, S.newContact],
    [null, E.priceAsked, S.interest],
    [S.newContact, E.patientMessage, S.newContact],
    [S.newContact, E.priceAsked, S.interest],
    [S.interest, E.slotsOffered, S.slotsOffered],
    [S.newContact, E.slotsOffered, S.slotsOffered],
    [S.slotsOffered, E.bookingStarted, S.bookingStarted],
    [S.bookingStarted, E.booked, S.booked],
    [S.slotsOffered, E.booked, S.booked],
    [S.booked, E.confirmed, S.confirmed],
    [S.confirmed, E.attended, S.attended],
    [S.booked, E.attended, S.attended],
    [S.attended, E.followUpDue, S.followUp],
    [S.booked, E.cancelled, S.serviceClarified],
    [S.confirmed, E.noShow, S.serviceClarified],
    [S.attended, E.noShow, S.serviceClarified],
    [S.serviceClarified, E.slotsOffered, S.slotsOffered],
    // A new cycle: the next session is booked after a visit.
    [S.attended, E.booked, S.booked],
    [S.followUp, E.booked, S.booked],
  ])('%s + %s -> %s', (stage, event, expected) => {
    expect(nextStage(stage, event)).toBe(expected);
  });

  it.each([
    [S.booked, E.patientMessage],
    [S.booked, E.priceAsked],
    [S.booked, E.slotsOffered],
    [S.booked, E.bookingStarted],
    [S.confirmed, E.booked],
    [S.attended, E.confirmed],
    [S.attended, E.slotsOffered],
    [S.followUp, E.priceAsked],
    [S.booked, E.followUpDue],
    [S.slotsOffered, E.priceAsked],
  ])('out of order: %s + %s stays', (stage, event) => {
    expect(nextStage(stage, event)).toBe(stage);
  });

  it('no stage from a lone follow-up', () => {
    expect(nextStage(null, E.followUpDue)).toBeNull();
  });
});

describe('asksPrice: a word signal, never stored as text', () => {
  it.each([
    'quanto custa a sessão?',
    'Qual o valor?',
    'qual o preço da consulta',
    'Quanto é?',
    'quanto fica a avaliação',
    'aceita pix? qual valor',
  ])('yes: %s', (text) => {
    expect(asksPrice(text)).toBe(true);
  });

  it.each(['tem horário amanhã?', 'obrigado, valeu!', 'oi', 'quanto tempo dura?'])(
    'no: %s',
    (text) => {
      expect(asksPrice(text)).toBe(false);
    },
  );
});
