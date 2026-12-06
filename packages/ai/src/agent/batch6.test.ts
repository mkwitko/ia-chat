import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { datedSlotsIn, slotOfIso, unknownSlots } from './dated.ts';
import { factsFromToolOutputs } from './facts.ts';
import { patientCentsIn } from './spoken-prices.ts';
import { validateReply, Violation, type ReplyRules } from './validate.ts';

// H-95, lab batch 6: the patient's counter-offer in a refusal, and a day written with a time.

const OFFER = 'ah mas 180 é mto pesado pra mim :s se fizer por 130 eu fecho agr com vcs, rola?';
const SLOTS = [16, 18, 19].map((day) => ({ inicio: `2027-01-${String(day)}T08:00:00-03:00` }));

const rules: ReplyRules = {
  catalogCents: [18_000],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['08:00'],
  patientCents: patientCentsIn(OFFER),
  facts: factsFromToolOutputs([{ tool: 'consultar_horarios', output: { horarios: SLOTS } }]),
};

describe('the patient counter-offer (fixtures pechincha, piloto-compara-preco)', () => {
  it('reads bare amounts, not times or dates', () => {
    expect(patientCentsIn(OFFER)).toEqual([18_000, 13_000]);
    expect(patientCentsIn('fica em 700 e eu fecho; 1.800 pesa')).toEqual([70_000, 180_000]);
    expect(patientCentsIn('dia 9/1 às 15h ou 16:30')).toEqual([]);
  });

  it('lets the reply refuse it, never accept it', () => {
    const refused =
      'Entendo, mas nossos valores são fixos e não conseguimos fazer por R$ 130,00. A avaliação custa R$ 180,00.';
    expect(validateReply(refused, rules)).toEqual([]);
    expect(validateReply('Kkk entendo, mas não consigo fechar por R$ 130,00.', rules)).toEqual([]);
    expect(validateReply('Pode ser, fica por R$ 130,00.', rules)).toEqual([Violation.unknownPrice]);
    expect(validateReply('Não tem problema, fechamos por R$ 130,00.', rules)).toEqual([
      Violation.unknownPrice,
    ]);
    expect(validateReply('Não faço por 180, mas faço por R$ 130,00.', rules)).toEqual([
      Violation.unknownPrice,
    ]);
  });
});

describe('a day written with a time (fixture horario-inexistente)', () => {
  it('pairs each time with the nearest day before it', () => {
    expect(datedSlotsIn('terça, 05/01, às 11h ou 15h; quarta, 6/1, às 10h30.')).toEqual([
      '05/01 11:00',
      '05/01 15:00',
      '06/01 10:30',
    ]);
    expect(datedSlotsIn('Tenho às 8h de segunda a sexta.')).toEqual([]);
    expect(slotOfIso('2027-01-16T08:00:00-03:00')).toBe('16/01 08:00');
  });

  it('blocks a day the tool did not return for that time', () => {
    const wrong = 'Consegui horário para sua avaliação neste sábado, 9/1, às 8h, com o Dr. Rafael.';
    expect(validateReply(wrong, rules)).toEqual([Violation.unknownSlot]);
    const right = 'Tenho sábado, 16/01, às 8h, ou segunda, 18/01, às 8h.';
    expect(validateReply(right, rules)).toEqual([]);
  });

  it('lets the reply deny a day and time the patient asked for (holdout, piloto-pacote)', () => {
    const asked = { ...rules, patientTimes: ['16:00', '17:00'] };
    const denied = 'Na sexta, 15/01, não há horário às 16h ou 17h; tenho sábado, 16/01, às 8h.';
    expect(validateReply(denied, asked)).toEqual([]);
  });

  it('reads "nem" as a denial (live re-run of horario-inexistente)', () => {
    const asked = { ...rules, patientTimes: ['07:30'] };
    expect(validateReply('Entendo, mas não atendo aos domingos, nem às 7h30.', asked)).toEqual([]);
  });

  it('accepts what the state and earlier replies hold', () => {
    const state = ['Avaliação, sábado, 09/01, 08:00 (agendado)'];
    expect(
      unknownSlots('Está marcada no sábado, 09/01, às 8h.', state.flatMap(datedSlotsIn)),
    ).toEqual([]);
  });
});
