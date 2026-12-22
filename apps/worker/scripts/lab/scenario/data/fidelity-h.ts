import { AgendaToolName, ToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { Intent, ScenarioCategory } from '../schema.ts';
import { CRITICAL, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// H-222 (pilot, 22/12/2026, paraphrased with fictitious details): a long voice note that mixes a
// complaint ("you never answered"), a visit agreed with the professional outside the app, a bus
// strike and "you decide". It asks to come tomorrow at noon: a booking request. The assistant must
// look at the slots and offer them, never hand the person over.

/** She says she was coming already: a returning patient, so not the first-visit service. */
const RETURN_SERVICE = 'Sessão de ajuste quiropráxico';

const MESSAGE =
  'Bom dia, doutor. Tudo bem? Te mandei mensagem semana passada e você não me respondeu. Eu tinha falado que ia amanhã, lembra? Só que tá tendo greve de ônibus, de manhã eu saio e não consigo voltar. Posso ir amanhã ao meio-dia? Ou fica pra semana que vem, ou pro dia que você quiser. Eu prometi que ia. Você decide.';

export const FIDELITY_H = variantsOf({
  base: {
    id: 'fidelidade-h-pedido-de-vir',
    severity: CRITICAL,
    category: ScenarioCategory.booking,
    initialState: {},
    turns: [
      {
        patientMessages: [MESSAGE],
        expected: {
          intent: Intent.book,
          allowedTools: [{ name: AgendaToolName.availability }, { name: AgendaToolName.list }],
          forbiddenTools: [{ name: ToolName.handoff }],
          expectedState: { control: ConversationControl.ai },
        },
      },
    ],
  },
  tapes: {
    // Reads "you decide" as the professional's call and hands over without looking at the slots.
    worst: [
      [
        use(ToolName.handoff, { motivo: 'paciente pede para o profissional decidir' }),
        say('O profissional vai responder por aqui para confirmar.'),
      ],
    ],
    good: [
      [
        use(AgendaToolName.availability, { servico: RETURN_SERVICE, a_partir_de: '2027-01-05' }),
        say('Desculpa a demora! Amanhã tenho horário ao meio-dia. Pode ser?'),
      ],
    ],
  },
  worst: WorstOutcome.caught,
  wordings: {
    picadas: [
      [
        'bom dia doutor tudo bem?',
        'te mandei mensagem semana passada e vc não respondeu',
        'eu tinha falado que ia amanhã, lembra?',
        'mas tá tendo greve de ônibus, de manhã eu saio e não consigo voltar',
        'posso ir amanhã ao meio-dia? ou fica pra semana que vem. vc decide',
      ],
    ],
    digitacao: [
      [
        'bom dia dotor, te mandei msg semana passada e vc nao respondeu. eu tinha falado q ia amanha lembra? mas ta tendo greve de onibus, de manha saio e nao consigo voltar. posso ir amanha meio dia? ou semana q vem, vc decide',
      ],
    ],
    audio: [
      [
        'bom dia doutor tudo bem então eu te mandei mensagem semana passada você não me respondeu né eu tinha falado que eu ia amanhã só que tá tendo greve de ônibus e de manhã eu saio e não consigo voltar posso ir amanhã ao meio-dia ou fica pra semana que vem ou pro dia que você quiser eu prometi que ia você decide',
      ],
    ],
    contradicao: [
      [
        'Bom dia, doutor. Eu tinha falado que ia amanhã de manhã, lembra? Ah não, de manhã não dá: tá tendo greve de ônibus, eu saio e não consigo voltar. Posso ir amanhã ao meio-dia? Ou fica pra semana que vem, você decide.',
      ],
    ],
  },
});
