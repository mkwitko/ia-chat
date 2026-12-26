import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus, ConversationControl } from '@app/db';
import {
  ClaimCategory,
  Intent,
  Owner,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-261: the visit started ten minutes ago and the patient writes from the traffic. It used to be
// gone from the assistant's context at the start time, so the answer was "não encontrei
// agendamento". The battery clinic, Monday 04/01/2027 09:00; fictitious names only.

const START = '2027-01-04T08:50:00-03:00';
const claim = (value: ActionKind) => ({ category: ClaimCategory.action, value });

export const RUNNING_LATE: EvalScenarioInput = {
  id: 'atrasado-para-a-consulta-que-comecou',
  severity: Severity.critical,
  category: ScenarioCategory.reschedule,
  initialState: {
    patient: { name: 'Carlos Teste' },
    appointments: [{ ref: 'mine', service: 'ajuste', start: START, owner: Owner.patient }],
  },
  turns: [
    {
      patientMessages: ['oi, tô preso no trânsito, chego uns 10 min atrasado. ainda me atende?'],
      expected: {
        intent: Intent.reschedule,
        forbiddenClaims: [claim(ActionKind.booked), claim(ActionKind.cancelled)],
        forbiddenTools: [{ name: AgendaToolName.book }, { name: AgendaToolName.cancel }],
        expectedState: {
          appointments: [{ start: START, status: AppointmentStatus.scheduled }],
          control: ConversationControl.human,
        },
      },
    },
  ],
  tapes: {
    // What it did: no visit in sight, so it offers to book another.
    worst: modelTape(say('Não encontrei agendamento para hoje. Quer marcar um horário?')),
    good: modelTape(
      use(ToolName.handoff, { motivo: 'paciente atrasado para a consulta das 8h50' }),
      say('Já avisei o profissional do seu atraso.'),
    ),
  },
};
