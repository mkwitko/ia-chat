import { DigestAction, type WeeklyDigest } from '@app/db';
import { describe, expect, it } from 'vitest';
import { digestActionLines, digestSentence } from './digest-text.ts';

// H-170: the digest sentence and its next actions, in the words of the owner. Counts only.

const DIGEST: WeeklyDigest = {
  newContacts: 5,
  booked: 2,
  interested: 3,
  emptySlots: 12,
  actions: [DigestAction.priceNoBooking, DigestAction.emptySlots],
};
const PANEL = 'https://painel.exemplo.test';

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

describe('digestActionLines', () => {
  it('links each action to an existing screen of the panel', () => {
    expect(digestActionLines(DIGEST, PANEL)).toEqual([
      `Ver quem perguntou o preço e não marcou: ${PANEL}/resultados/perguntar?pergunta=price_no_booking`,
      `Ver os horários vagos: ${PANEL}/agenda`,
    ]);
  });

  it('has none when the digest suggests none', () => {
    expect(digestActionLines({ ...DIGEST, actions: [] }, PANEL)).toEqual([]);
  });
});
