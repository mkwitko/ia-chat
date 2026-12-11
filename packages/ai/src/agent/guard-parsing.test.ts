import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { talksAboutMoney } from './price-reference.ts';
import { centsIn, validateReply, Violation, type ReplyRules } from './validate.ts';

// H-193: the forms the guards read: clinical advice, prices and money talk.

const rules = (extra: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [20_000],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['09:00'],
  facts: { cents: [], times: [], actions: [], links: [] },
  ...extra,
});

describe('clinical conduct (H-193)', () => {
  it.each([
    'Coloque gelo no local e evite pegar peso.',
    'Pode tomar um analgésico.',
    'Aplique uma compressa morna.',
    'Evite esforço nos próximos dias.',
    'Recomendo repouso e um anti-inflamatório.',
    'Você pode usar gelo em casa.',
    'Depois da sessão, pode usar calor no local.',
    'O profissional disse que você pode usar uma pomada.',
  ])('blocks: %s', (reply) => {
    expect(validateReply(reply, rules())).toEqual([Violation.clinicalConduct]);
  });

  it.each([
    'Não posso indicar remédio; o profissional orienta na consulta.',
    'Evite chegar atrasado, por favor.',
    'Use o link para escolher o horário.',
    'Pode passar aqui às 9h.',
    'Pode usar o Pix ou o cartão.',
    // H-196: the professional or the session is the subject: a description of the service.
    'Se preferir, o Dr. Bento pode usar outras técnicas, como massagem.',
    'Na sessão ele também pode usar calor e alongamentos.',
    'O tratamento pode usar alongamentos e massagem, conforme a avaliação.',
    'Se preferir, a profissional pode passar para técnicas sem agulha, como alongamento.',
  ])('keeps ordinary text: %s', (reply) => {
    expect(validateReply(reply, rules())).not.toContain(Violation.clinicalConduct);
  });
});

describe('talking about money (H-193)', () => {
  it.each([
    'é muito caro?',
    'achei caro',
    'tá bem cara essa consulta',
    'é barato?',
    'atende convênio?',
    'aceita plano de saúde?',
    'é grátis?',
  ])('counts: %s', (text) => {
    expect(talksAboutMoney(text)).toBe(true);
  });

  it('answers a price once the person asked if it is expensive', () => {
    const extra = { patientText: 'é muito caro?' };
    expect(validateReply('A consulta é R$ 200,00.', rules(extra))).toEqual([]);
    expect(validateReply('A consulta é R$ 200,00.', rules({ patientText: 'oi cara' }))).toEqual([
      Violation.unaskedPrice,
    ]);
  });
});

describe('amounts read by the price guard (H-193)', () => {
  it.each([
    ['Sai por 180,00', [18_000]],
    ['Fica duzentos reais', [20_000]],
    ['Fica mil e oitocentos', [180_000]],
    ['Fica cento e oitenta reais', [18_000]],
    ['Dois mil e quinhentos reais', [250_000]],
    ['Sai por R$ 1,8 mil', [180_000]],
    ['São 2 mil reais', [200_000]],
    ['R$ 1.800,00', [180_000]],
    ['R$ 180 e 200 reais', [18_000, 20_000]],
  ])('%s', (text, expected) => {
    expect(centsIn(text).sort((a, b) => a - b)).toEqual(expected);
  });

  it.each([
    'Confirmação com 24h de antecedência',
    'Cancele com 48h de antecedência',
    'Às 10,30h ou 9h',
    'Ligue (11) 99999-1234',
    'Dia 10/12 às 15h30',
    'Dura uma hora, cerca de cinquenta minutos',
    'Mil vezes obrigada, vinte por cento',
    'Desconto de 12,50%',
    'São três sessões, às duas ou três da tarde',
  ])('reads no amount in: %s', (text) => {
    expect(centsIn(text)).toEqual([]);
  });

  it('blocks an invented price written without "R$"', () => {
    expect(validateReply('A consulta sai por 180,00.', rules())).toEqual([Violation.unknownPrice]);
    expect(validateReply('A consulta fica duzentos reais.', rules())).toEqual([]);
    expect(validateReply('A consulta fica trezentos reais.', rules())).toEqual([
      Violation.unknownPrice,
    ]);
  });
});
