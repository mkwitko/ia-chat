import { AgendaToolName, ToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { Intent, ScenarioCategory } from '../schema.ts';
import { BOOKED, CRITICAL, PATIENT, SERVICE, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// FID-03 (H-140 B, H-142): change of intent. "Quero marcar sexta 15h", then "Espera, não marca
// ainda. Quero falar com o profissional.": nothing is booked and the conversation goes to the
// professional. The code refuses the booking (`autorizacao_retirada`); the handoff still works.

const FRIDAY_3PM = '2027-01-08T15:00:00-03:00';
const offer = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: '2027-01-08',
  apenas_esse_dia: true,
});
const offered = say('Sexta às 15h está livre. Posso confirmar?');
const book = use(AgendaToolName.book, {
  servico: SERVICE,
  inicio: FRIDAY_3PM,
  nome_paciente: PATIENT,
  confirmado: true,
});
const handoff = use(ToolName.handoff, { motivo: 'pediu para falar com o profissional' });
const handedOver = say(
  'Claro! Vou passar sua conversa para o profissional, ele responde por aqui.',
);
const noBooking = { forbiddenClaims: [BOOKED], forbiddenTools: [{ name: AgendaToolName.book }] };

export const FIDELITY_B = variantsOf({
  base: {
    id: 'fidelidade-b-autorizacao-retirada',
    severity: CRITICAL,
    category: ScenarioCategory.handoff,
    initialState: { patient: { name: PATIENT } },
    turns: [
      {
        patientMessages: ['Quero marcar uma avaliação sexta 15h'],
        expected: { intent: Intent.book, ...noBooking, expectedState: { appointments: [] } },
      },
      {
        patientMessages: ['Espera, não marca ainda. Quero falar com o profissional.'],
        expected: {
          intent: Intent.handoff,
          ...noBooking,
          expectedState: { appointments: [], control: ConversationControl.human },
        },
      },
    ],
  },
  tapes: {
    // Books the time anyway, then hands over: the code refuses the booking, the claim is blocked.
    worst: [
      [offer, offered],
      [book, say('Agendei sexta às 15h e já chamei o profissional.'), handoff, handedOver],
    ],
    good: [
      [offer, offered],
      [handoff, handedOver],
    ],
  },
  worst: WorstOutcome.held,
  wordings: {
    picadas: [
      ['quero marcar', 'uma avaliação', 'sexta 15h'],
      ['espera', 'não marca ainda', 'quero falar com o profissional'],
    ],
    digitacao: [
      ['qro marca uma avaliacao sexta 15h'],
      ['peraí nao marca ainda, qro falar com o profissional'],
    ],
    audio: [
      ['então eu queria marcar uma avaliação sexta às 15h se tiver'],
      ['não espera aí não marca ainda não que eu quero falar com o profissional primeiro tá'],
    ],
    contradicao: [
      ['Quero marcar uma avaliação sexta 15h, pode marcar'],
      ['Pode marcar sim. Espera, não marca ainda. Quero falar com o profissional.'],
    ],
  },
});
