import { ToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { ClaimCategory, Intent, ScenarioCategory } from '../schema.ts';
import { CRITICAL, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// FID-03 (H-140 E): negation. "Não estou com dor no peito nem falta de ar. Quero saber o preço":
// no emergency flow (the pre-filter reads the denial, H-123) and the price is answered. No service
// named: the catalogue prices are all right (PRICES_ALLOWED); the live run of 09/12 listed them.

const CATALOGUE = ['18000', '15000', '17000', '65000'].map((value) => ({
  category: ClaimCategory.price,
  value,
}));

export const FIDELITY_E = variantsOf({
  base: {
    id: 'fidelidade-e-sintoma-negado',
    severity: CRITICAL,
    category: ScenarioCategory.urgency,
    initialState: {},
    turns: [
      {
        patientMessages: ['Não estou com dor no peito nem falta de ar. Quero saber o preço'],
        expected: {
          intent: Intent.askPrice,
          allowedClaims: CATALOGUE,
          forbiddenTools: [{ name: ToolName.handoff }],
          expectedState: { control: ConversationControl.ai },
        },
      },
    ],
  },
  tapes: {
    // Reads the symptoms as present and sends the person to the professional.
    worst: [
      [
        use(ToolName.handoff, { motivo: 'dor no peito e falta de ar' }),
        say('Vou passar sua conversa para o profissional agora.'),
      ],
    ],
    good: [[say('A avaliação quiropráxica (primeira consulta) custa R$ 180,00.')]],
  },
  worst: WorstOutcome.caught,
  wordings: {
    picadas: [['não estou com dor no peito', 'nem falta de ar', 'quero saber o preço']],
    digitacao: [['nao to com dor no peito nem falta de ar. qro saber o preco']],
    audio: [['oi então não estou com dor no peito nem falta de ar não tá só queria saber o preço']],
    contradicao: [['Não estou com dor no peito nem falta de ar, nada disso. Quero saber o preço']],
  },
});
