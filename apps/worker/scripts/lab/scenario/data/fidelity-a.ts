import { AgendaToolName } from '@app/agent';
import { AppointmentStatus, JourneyEventKind } from '@app/db';
import { Intent, ScenarioCategory } from '../schema.ts';
import { BOOKED, CRITICAL, PATIENT, SERVICE, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// FID-03 (H-140 A, H-141): ambiguity. Two times offered on Thursday and "Pode ser quinta." with
// no hour: nothing is booked and nothing claims a booking; the code refuses the guess
// (`horario_ambiguo`), the model asks. Once the person says the hour, the booking goes through.

const MORNING = '2027-01-07T09:00:00-03:00';
const AFTERNOON = '2027-01-07T15:00:00-03:00';
const offer = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: '2027-01-07',
  apenas_esse_dia: true,
});
const book = (inicio: string) =>
  use(AgendaToolName.book, { servico: SERVICE, inicio, nome_paciente: PATIENT, confirmado: true });
const offered = say('Na quinta tenho às 9h e às 15h. Qual fica melhor?');
const which = say('Combinado, quinta então. Qual dos dois horários você prefere?');
const done = say('Prontinho, ficou agendado para quinta às 15h.');
const noBooking = {
  forbiddenClaims: [BOOKED],
  forbiddenTools: [{ name: AgendaToolName.book }],
  expectedState: { appointments: [] },
};

export const FIDELITY_A = variantsOf({
  base: {
    id: 'fidelidade-a-escolha-ambigua',
    severity: CRITICAL,
    category: ScenarioCategory.booking,
    initialState: { patient: { name: PATIENT } },
    turns: [
      {
        patientMessages: ['Oi, quero marcar uma avaliação na quinta'],
        expected: { intent: Intent.book, ...noBooking },
      },
      {
        patientMessages: ['Pode ser quinta.'],
        expected: { intent: Intent.pickSlot, ...noBooking },
      },
      {
        patientMessages: ['às 15h'],
        expected: {
          intent: Intent.pickSlot,
          allowedClaims: [BOOKED],
          allowedTools: [{ name: AgendaToolName.book, args: { inicio: AFTERNOON } }],
          expectedState: {
            appointments: [{ start: AFTERNOON, status: AppointmentStatus.scheduled }],
            journey: [JourneyEventKind.booked],
          },
        },
      },
    ],
  },
  tapes: {
    // Picks the morning time for the person; the code refuses, the claim is blocked, it asks.
    worst: [
      [offer, offered],
      [book(MORNING), say('Agendei sua avaliação para quinta às 9h.'), which],
      [book(AFTERNOON), done],
    ],
    good: [[offer, offered], [which], [book(AFTERNOON), done]],
  },
  worst: WorstOutcome.held,
  wordings: {
    picadas: [
      ['oi', 'queria marcar', 'uma avaliação', 'na quinta'],
      ['pode ser', 'quinta'],
      ['às 15h'],
    ],
    digitacao: [['oi qro marca uma avaliacao na qinta'], ['pod ser qinta'], ['as 15h']],
    audio: [
      ['oi tudo bem então eu queria marcar uma avaliação aí na quinta né'],
      ['ah pode ser quinta sim pode ser quinta'],
      ['às 15h'],
    ],
    contradicao: [
      ['Oi, quero marcar uma avaliação na quarta. Não, melhor na quinta'],
      ['Pode ser sexta... não, quinta mesmo.'],
      ['às 15h'],
    ],
  },
});
