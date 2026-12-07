import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { discountPercentsIn } from './discount-claims.ts';
import { factsFromToolOutputs, validateReply, Violation, type ReplyRules } from './validate.ts';

// H-112: a discount (percentage or amount) is true only when consultar_descontos returned it.

const rules = (overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [20_000],
  pricesForbidden: false,
  sensitivity: Sensitivity.none,
  forbiddenTerms: [],
  allowedTimes: [],
  facts: { cents: [], times: [], actions: [], links: [] },
  ...overrides,
});

const TOOL_OUTPUT = {
  descontos: [
    {
      servico: 'Consulta',
      desconto_percentual: 10,
      desconto_centavos: 2_000,
      valor_com_desconto_centavos: 18_000,
      condicao: 'pagamento à vista',
    },
  ],
};
const facts = factsFromToolOutputs([{ tool: 'consultar_descontos', output: TOOL_OUTPUT }]);

describe('discount claims', () => {
  it('reads a percentage said as a discount, in both orders, and nothing else', () => {
    expect(discountPercentsIn('Tem 10% de desconto e desconto de 15%.')).toEqual([10, 15]);
    expect(discountPercentsIn('Atendimento 100% dedicado.')).toEqual([]);
  });

  it('collects the percentage and the amounts the tool returned', () => {
    expect(facts.percents).toEqual([10]);
    expect(facts.cents).toEqual([2_000, 18_000]);
  });

  it('accepts the discount and the final price that came from the tool', () => {
    const text = 'À vista tem 10% de desconto: fica R$ 180,00 (R$ 20,00 a menos).';
    expect(validateReply(text, rules({ facts }))).toEqual([]);
  });

  it('blocks a discount percentage the tool did not return', () => {
    expect(validateReply('Faço 20% de desconto pra você.', rules({ facts }))).toEqual([
      Violation.unknownPrice,
    ]);
    expect(validateReply('Tem 10% de desconto.', rules())).toEqual([Violation.unknownPrice]);
  });

  it('blocks a discounted price the tool did not return', () => {
    expect(validateReply('Com desconto fica R$ 170,00.', rules({ facts }))).toEqual([
      Violation.unknownPrice,
    ]);
  });

  it('blocks any discount percentage when prices are forbidden', () => {
    expect(validateReply('Tem 10% de desconto.', rules({ pricesForbidden: true, facts }))).toEqual([
      Violation.forbiddenPrice,
    ]);
  });
});
