import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { validateReply, Violation, type ReplyRules } from './validate.ts';

// H-163: "quanto custa a primeira?" after two services were listed points at either one. The
// assistant asks which before it quotes a price; quoting both (or one) is a guess.

const ADJUSTMENT = 'Sessão de ajuste quiropráxico';
const EVALUATION = 'Avaliação quiropráxica (primeira consulta)';
const LISTED = `Temos a ${ADJUSTMENT.toLowerCase()} e a ${EVALUATION.toLowerCase()}. Quer saber de alguma?`;
const SERVICES = [ADJUSTMENT, EVALUATION];

const rules = (patient: string, overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [15000, 18000],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: [],
  facts: { cents: [], times: [], actions: [], links: [] },
  lastExchange: {
    assistant: LISTED,
    patient,
    before: 'quais atendimentos vocês fazem?',
    services: SERVICES,
  },
  ...overrides,
});

const BOTH = 'A primeira custa R$ 180,00 e a segunda R$ 150,00.';
const ONE = 'A primeira custa R$ 150,00.';
const ASK = 'Você quer o valor da primeira consulta ou do primeiro serviço da lista?';

describe('ambiguous reference to a listed item (H-163)', () => {
  const ambiguous = [
    'Quanto custa a primeira?',
    'qnto custa a primera?',
    'quanto é a segunda',
    'e a outra, quanto custa?',
    'qual o valor dessa?',
    'quanto custa a mais cara',
    'preço da primeira',
    'tá e quanto que custa a primeira',
    'quanto custa a segunda? não, a primeira.',
  ];

  it('blocks a price in the reply, one or both', () => {
    for (const patient of ambiguous)
      for (const text of [BOTH, ONE])
        expect(validateReply(text, rules(patient)), `${patient} / ${text}`).toContain(
          Violation.ambiguousReference,
        );
  });

  it('lets the question through', () => {
    for (const patient of ambiguous)
      expect(validateReply(ASK, rules(patient)), patient).toEqual([]);
  });

  it('does not fire when the person names the service', () => {
    for (const patient of [
      'quanto custa a primeira consulta?',
      'quanto custa a primera consulta',
      'valor da sessão de ajuste quiropráxico',
      'quanto custa a avaliação?',
    ])
      expect(validateReply(BOTH, rules(patient)), patient).not.toContain(
        Violation.ambiguousReference,
      );
  });

  it('does not fire when no price is asked, and a bare price question still lists all (H-152 E)', () => {
    expect(validateReply('Atendo na segunda e na terça.', rules('e a segunda?'))).toEqual([]);
    expect(validateReply(BOTH, rules('quero saber o preço'))).not.toContain(
      Violation.ambiguousReference,
    );
  });

  it('does not fire with a single item in the last reply', () => {
    const single = rules('quanto custa a primeira?', {
      lastExchange: {
        assistant: `Temos a ${ADJUSTMENT.toLowerCase()}.`,
        patient: 'quanto custa a primeira?',
        before: 'o que vocês fazem?',
        services: SERVICES,
      },
    });
    expect(validateReply(ONE, single)).not.toContain(Violation.ambiguousReference);
  });

  it('does not fire when "a primeira" answers the question that was asked', () => {
    const answered = rules('a primeira', {
      lastExchange: {
        assistant: `${ASK} (${ADJUSTMENT.toLowerCase()}, ${EVALUATION.toLowerCase()})`,
        patient: 'a primeira',
        before: 'quanto custa a primeira?',
        services: SERVICES,
      },
    });
    expect(validateReply('A primeira consulta custa R$ 180,00.', answered)).not.toContain(
      Violation.ambiguousReference,
    );
  });

  it('does nothing without a last exchange', () => {
    expect(validateReply(BOTH, rules('x', { lastExchange: undefined }))).not.toContain(
      Violation.ambiguousReference,
    );
  });
});

// H-179 (live run of 09/12, fidelidade-c): the first answer listed every service with its price
// although the person only asked what is offered.
describe('a price nobody asked for (H-179)', () => {
  const asked = (patientText: string) => ({ ...rules(''), lastExchange: undefined, patientText });
  const WITH_PRICES =
    'Fazemos avaliação quiropráxica (R$ 180,00), liberação miofascial e sessão de ajuste (R$ 150,00).';
  const NAMES_ONLY = 'Fazemos avaliação quiropráxica, liberação miofascial e sessão de ajuste.';

  it('blocks amounts in the answer to "quais atendimentos vocês fazem"', () => {
    for (const said of [
      'Oi, quais atendimentos vocês fazem?',
      'oi quais atendimento voces fazem',
    ]) {
      expect(validateReply(WITH_PRICES, asked(said))).toContain(Violation.unaskedPrice);
      expect(validateReply(NAMES_ONLY, asked(said))).toEqual([]);
    }
  });

  it('allows them once the person asked about price, even earlier in the conversation', () => {
    for (const said of [
      'Quanto custa a primeira?',
      'qnto custa a primera?',
      'quero saber o preço',
      'quais atendimentos\nvalores?',
      // H-231 (pilot): plural and short forms.
      'Está qtos a consulta?',
      'quantos reais fica?',
      'qnta é a sessão?',
    ])
      expect(validateReply(WITH_PRICES, asked(said))).not.toContain(Violation.unaskedPrice);
  });
});
