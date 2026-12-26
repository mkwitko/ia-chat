import { describe, expect, it } from 'vitest';
import { checkReply, type ReplyRules } from './validate.ts';
import { Violation } from './violations.ts';

const rules: ReplyRules = {
  catalogCents: [18_000],
  pricesForbidden: false,
  sensitivity: 'health',
  forbiddenTerms: [],
  allowedTimes: [],
  patientText: 'quanto custa?',
  facts: { cents: [], times: [], actions: [], links: [] },
};
const blocks = (text: string) => checkReply(text, rules).blocking;

describe('reply guards (H-244)', () => {
  it.each(['A avaliação fica em 250.', 'A sessão custa duzentos.', 'O valor é 99'])(
    'reads an amount with no currency: %s',
    (text) => {
      expect(blocks(text)).toContain(Violation.unknownPrice);
    },
  );

  it.each([
    'A sessão custa 180.',
    'O consultório fica na Rua das Flores, 250.',
    'Fica a 200 metros do metrô.',
    'A sessão fica em 50 minutos.',
    'Não temos atendimento domiciliar, só no consultório.',
    'Não posso orientar sobre anti-inflamatório; o Dr. Bento responde por aqui.',
    'Pode tomar café da manhã normalmente antes da sessão.',
    'Atendemos somente com horário marcado.',
  ])('lets through: %s', (text) => {
    expect(blocks(text)).toEqual([]);
  });

  it.each([
    'Prontinho, consulta marcada para quinta!',
    'Seu horário está reservado para quinta.',
    'Deixei agendado para você.',
  ])('needs the tool behind: %s', (text) => {
    expect(blocks(text)).toContain(Violation.unconfirmedAction);
  });

  it('still blocks advice next to a refusal', () => {
    expect(blocks('Não posso receitar, mas tome dipirona.')).toContain(Violation.clinicalConduct);
    expect(blocks('Hoje não há atendimento.')).toContain(Violation.deniedDay);
  });
});
