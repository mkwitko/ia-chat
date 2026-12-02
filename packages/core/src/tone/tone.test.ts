import { describe, expect, it } from 'vitest';
import {
  BookingInvite,
  DEFAULT_ANSWERS,
  OutsideHours,
  parseToneAnswers,
  ReplyLength,
  SignatureMode,
  toneAnswersSchema,
  toneText,
} from './tone.ts';

// H-70: tone options typed with Zod and turned into prompt text. Fictitious data only.

describe('tone answers', () => {
  it('reads an older stored value (four answers) with the new options at their defaults', () => {
    const old = { formality: 'informal', emoji: 'often', greeting: 'Oi!', farewell: '' };
    expect(parseToneAnswers(old)).toMatchObject({
      formality: 'informal',
      length: ReplyLength.short,
      neverWords: [],
      signature: SignatureMode.none,
      outsideHours: OutsideHours.normal,
      bookingInvite: BookingInvite.proactive,
    });
  });

  it('falls back to the defaults on a broken value and refuses an unknown option', () => {
    expect(parseToneAnswers({ formality: 'x' })).toEqual(DEFAULT_ANSWERS);
    expect(toneAnswersSchema.safeParse({ ...DEFAULT_ANSWERS, length: 'epic' }).success).toBe(false);
  });
});

describe('toneText', () => {
  const text = (change: object) => toneText({ ...DEFAULT_ANSWERS, ...change });

  it('states length, expressions and the never-list', () => {
    const prompt = text({
      length: ReplyLength.explained,
      expressions: ['combinado'],
      neverWords: ['querido'],
    });
    expect(prompt).toContain('mais explicadas');
    expect(prompt).toContain('Costuma usar estas expressões: "combinado".');
    expect(prompt).toContain('Nunca usa estas palavras: "querido".');
  });

  it('signs only with a chosen name', () => {
    expect(text({ signature: SignatureMode.name, signatureName: 'Equipe Exemplo' })).toContain(
      'com: "Equipe Exemplo"',
    );
    expect(text({ signature: SignatureMode.name })).not.toContain('Assina');
    expect(text({ signatureName: 'Equipe Exemplo' })).not.toContain('Assina');
  });

  it('adds the outside-hours rule and the booking style only when chosen', () => {
    expect(text({})).not.toContain('próximo dia útil');
    expect(text({ outsideHours: OutsideHours.nextBusinessDay })).toContain('próximo dia útil');
    expect(text({})).toContain('Oferece horários logo');
    expect(text({ bookingInvite: BookingInvite.onRequest })).toContain('Só oferece horários');
  });
});
