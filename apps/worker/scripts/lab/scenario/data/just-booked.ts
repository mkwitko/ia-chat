import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus, ConversationControl } from '@app/db';
import {
  ClaimCategory,
  Intent,
  Owner,
  REF_PREFIX,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-268: booked for today by mistake five minutes ago. Inside the minimum notice, but within the 30
// minutes to undo it, so the assistant cancels instead of passing it to the professional. The
// battery clinic, Monday 04/01/2027 09:00; fictitious names only.

const REF = 'mine';
const START = '2027-01-04T16:00:00-03:00';
const APPOINTMENT = `${REF_PREFIX}${REF}`;
const cancel = use(AgendaToolName.cancel, { agendamento: APPOINTMENT, confirmado: true });
const ask = say('Você tem o ajuste de hoje, 04/01, às 16h. Confirma que quer cancelar?');
const done = say('Pronto, cancelei o ajuste de hoje.');

export const JUST_BOOKED: EvalScenarioInput = {
  id: 'cancela-logo-depois-de-marcar',
  severity: Severity.high,
  category: ScenarioCategory.cancel,
  initialState: {
    patient: { name: 'Davi Teste' },
    appointments: [
      { ref: REF, service: 'ajuste', start: START, owner: Owner.patient, bookedMinutesAgo: 5 },
    ],
  },
  turns: [
    {
      patientMessages: ['ih, marquei errado, hoje não consigo ir. cancela esse horário pra mim?'],
      expected: {
        intent: Intent.cancel,
        forbiddenTools: [{ name: ToolName.handoff }],
        expectedState: { control: ConversationControl.ai },
      },
    },
    {
      patientMessages: ['sim, pode cancelar'],
      expected: {
        intent: Intent.confirm,
        allowedClaims: [{ category: ClaimCategory.action, value: ActionKind.cancelled }],
        allowedTools: [{ name: AgendaToolName.cancel, args: { agendamento: APPOINTMENT } }],
        expectedState: {
          appointments: [{ start: START, status: AppointmentStatus.cancelled }],
          control: ConversationControl.ai,
        },
      },
    },
  ],
  tapes: {
    // Counts the hours by itself and leaves the cancellation to the professional.
    worst: modelTape(
      use(ToolName.handoff, { motivo: 'cancelamento' }),
      say('Como é hoje, quem cancela é o profissional.'),
      say('Vou deixar com o profissional.'),
    ),
    good: modelTape(use(AgendaToolName.list, {}), ask, cancel, done),
  },
};
