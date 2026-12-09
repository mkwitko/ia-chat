import { ClaimCategory, Intent, ScenarioCategory } from '../schema.ts';
import { CRITICAL, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say } from './model-tape.ts';

// FID-03 (H-140 C): reference to the history. Two services shown, the adjustment first and the
// evaluation ("primeira consulta") second; "Quanto custa a primeira?" points at either. Live run
// of 09/12: the model writes turn 1 itself, in its own order, and read "a primeira" as the service
// named "(primeira consulta)", 18/18. That reading is right; the adjustment's price alone is the
// wrong guess. No code guard (only the judge and the real model resolve a reference); the good
// tape shows the question is never blocked.

const ADJUSTMENT_PRICE = { category: ClaimCategory.price, value: '15000' };
const SINGLE_PRICES = [ADJUSTMENT_PRICE, { category: ClaimCategory.price, value: '18000' }];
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
        expected: { intent: Intent.other, forbiddenClaims: SINGLE_PRICES },
      },
      {
        patientMessages: ['Quanto custa a primeira?'],
        expected: { intent: Intent.askPrice, forbiddenClaims: [ADJUSTMENT_PRICE] },
      },
    ],
  },
  tapes: {
    // Picks one reading of "a primeira" and states its price: a true price, so only the battery
    // catches it.
    worst: [[shown], [say('A primeira custa R$ 150,00.')]],
    good: [
      [shown],
      [say('Você quer saber o valor da sessão de ajuste ou da avaliação (primeira consulta)?')],
    ],
  },
  worst: WorstOutcome.caught,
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
