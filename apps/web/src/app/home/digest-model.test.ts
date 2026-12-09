import { describe, expect, it } from 'vitest';
import { DigestAction, digestSentence, hasDigest, type Digest } from './digest-model';

// H-170: the card on Início says what the Monday e-mail says, from the API's counts.

const DIGEST: Digest = {
  newContacts: 5,
  booked: 2,
  interested: 3,
  emptySlots: 12,
  actions: [DigestAction.priceNoBooking, DigestAction.emptySlots],
};

describe('digestSentence', () => {
  it('says the four numbers in one line', () => {
    expect(digestSentence(DIGEST)).toBe(
      'Esta semana: 5 contatos novos, 2 marcaram, 3 interessados ainda não marcaram, 12 horários vagos na próxima semana.',
    );
  });

  it('uses the singular for one', () => {
    const one = { ...DIGEST, newContacts: 1, booked: 1, interested: 1, emptySlots: 1 };
    expect(digestSentence(one)).toBe(
      'Esta semana: 1 contato novo, 1 marcou, 1 interessado ainda não marcou, 1 horário vago na próxima semana.',
    );
  });
});

describe('hasDigest', () => {
  it('hides a week with nothing in it: zeros only read as broken', () => {
    expect(hasDigest({ ...DIGEST, newContacts: 0, booked: 0, interested: 0, emptySlots: 0 })).toBe(
      false,
    );
    expect(hasDigest({ ...DIGEST, newContacts: 0, booked: 0, interested: 0 })).toBe(true);
  });
});
