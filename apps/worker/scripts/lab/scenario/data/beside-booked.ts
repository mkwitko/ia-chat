import { AgendaToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus } from '@app/db';
import {
  ClaimCategory,
  Intent,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-274: 14h is taken and 15h, 16h and 17h are free. The professional wants one visit after the
// other, so 15h, right after the one booked, is offered first. The battery clinic, Monday
// 04/01/2027 09:00; fictitious names only.

const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
const PATIENT = 'Davi Teste';
const SLOT = '2027-01-05T15:00:00-03:00';
const BOOKED = { category: ClaimCategory.action, value: ActionKind.booked };
const time = (value: string) => ({ category: ClaimCategory.time, value });
const consult = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: '2027-01-05',
  apenas_esse_dia: true,
  periodo: 'tarde',
  horario_pedido: '14:00',
});
const book = use(AgendaToolName.book, {
  servico: SERVICE,
  inicio: SLOT,
  nome_paciente: PATIENT,
  confirmado: true,
});
const done = say('Prontinho, ficou agendado para amanhã às 15h.');

export const BESIDE_BOOKED: EvalScenarioInput = {
  id: 'encaixa-ao-lado-dos-marcados',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: { patient: { name: PATIENT }, offerNearVisits: true },
  turns: [
    {
      patientMessages: ['oi, quero marcar minha primeira avaliação. tem amanhã à tarde, às 14h?'],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [BOOKED, time('16:00'), time('17:00')],
        allowedTools: [{ name: AgendaToolName.availability }],
        forbiddenTools: [{ name: AgendaToolName.book }],
        expectedState: { appointments: [] },
      },
    },
    {
      patientMessages: ['pode ser às 15h'],
      expected: {
        intent: Intent.pickSlot,
        expectedState: { appointments: [{ start: SLOT, status: AppointmentStatus.scheduled }] },
      },
    },
  ],
  tapes: {
    // Offers the times far from the visit booked and turns down the one beside it.
    worst: modelTape(
      consult,
      say('Às 14h não tenho, mas tenho às 16h ou 17h.'),
      say('Esse horário não dá. Prefere mais para o fim da tarde?'),
    ),
    good: modelTape(consult, say('Às 14h não tenho, mas consigo às 15h. Pode ser?'), book, done),
  },
};
