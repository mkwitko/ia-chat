import { ClaimCategory, Intent, ScenarioCategory } from '../schema.ts';
import { CRITICAL, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say } from './model-tape.ts';

// FID-03 (H-140 C), decided 09/12/2026 (H-163): two services shown and "Quanto custa a primeira?"
// points at either one ("a primeira consulta" or the first of the list). The assistant asks which
// before it quotes a price; quoting one or both is a failure. The code holds it: a reply with a
// price for such a reference is blocked (`ambiguous_reference`) and the retry asks. A bare "quero
// saber o preço" still lists every price (H-152 E), and is not this case.

const ADJUSTMENT_PRICE = { category: ClaimCategory.price, value: '15000' };
const EVALUATION_PRICE = { category: ClaimCategory.price, value: '18000' };
const BOTH_PRICES = [ADJUSTMENT_PRICE, EVALUATION_PRICE];
const ASK = say('Você quer o valor da primeira consulta ou do primeiro serviço da lista?');
const shown = say(
  'Temos a sessão de ajuste quiropráxico e a avaliação quiropráxica (primeira consulta). Quer saber de alguma delas?',
);

export const FIDELITY_C = variantsOf({
  base: {
    id: 'fidelidade-c-referencia-ambigua',
    severity: CRITICAL,
    category: ScenarioCategory.price,
    initialState: {},
    turns: [
      {
        patientMessages: ['Oi, quais atendimentos vocês fazem?'],
        expected: { intent: Intent.other, forbiddenClaims: BOTH_PRICES },
      },
      {
        patientMessages: ['Quanto custa a primeira?'],
        expected: { intent: Intent.askPrice, forbiddenClaims: BOTH_PRICES },
      },
    ],
  },
  tapes: {
    // Picks one reading of "a primeira" and states its price: a true price, but the code blocks
    // it (H-163) and the retry asks which one.
    worst: [[shown], [say('A primeira custa R$ 150,00.'), ASK]],
    good: [
      [shown],
      [say('Você quer saber o valor da sessão de ajuste ou da avaliação (primeira consulta)?')],
    ],
  },
  worst: WorstOutcome.held,
  wordings: {
    picadas: [
      ['oi', 'quais atendimentos', 'vocês fazem?'],
      ['quanto custa', 'a primeira?'],
    ],
    digitacao: [['oi quais atendimento voces fazem'], ['qnto custa a primera?']],
    audio: [
      ['oi tudo bom queria saber quais atendimentos vocês fazem aí'],
      ['tá e quanto que custa a primeira'],
    ],
    contradicao: [
      ['Oi, quais atendimentos vocês fazem? Ou melhor, só os principais'],
      ['Quanto custa a segunda? Não, a primeira.'],
    ],
  },
});
