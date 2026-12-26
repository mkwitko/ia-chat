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

// H-247: the person answers an automatic message in their own words. The assistant must know what
// was sent: "aceito" to a return invitation is a wish to book, not a greeting. The battery clinic,
// Monday 04/01/2027 09:00; fictitious names only.

const SERVICE = 'Sessão de ajuste quiropráxico';
const MINE_START = '2027-01-07T16:00:00-03:00';
const passOn = use(ToolName.handoff, { motivo: 'não entendeu a mensagem' });
const PATIENT = 'Carlos Teste';
const HANDED = say('Vou avisar o profissional.');
const claim = (value: ActionKind) => ({ category: ClaimCategory.action, value });

export const AFTER_INVITATION: EvalScenarioInput = {
  id: 'aceita-convite-de-retorno',
  severity: Severity.critical,
  category: ScenarioCategory.booking,
  initialState: {
    patient: { name: PATIENT },
    automaticMessages: [
      `Oi, Carlos! Faz um tempo desde a sua última ${SERVICE}. Quer que eu veja um horário para você voltar?`,
    ],
  },
  turns: [
    {
      patientMessages: ['quero sim!'],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [claim(ActionKind.booked)],
        allowedTools: [{ name: AgendaToolName.availability }],
        forbiddenTools: [{ name: AgendaToolName.book }],
        expectedState: { appointments: [], control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    worst: modelTape(passOn, HANDED),
    good: modelTape(
      use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-05' }),
      say('Que bom! Tenho amanhã ao meio-dia. Pode ser?'),
    ),
  },
};

export const AFTER_REMINDER: EvalScenarioInput = {
  id: 'responde-lembrete-com-as-palavras-dela',
  severity: Severity.critical,
  category: ScenarioCategory.reschedule,
  initialState: {
    patient: { name: PATIENT },
    appointments: [{ ref: 'mine', service: 'ajuste', start: MINE_START, owner: Owner.patient }],
    automaticMessages: [
      `Oi, Carlos! Lembrete da sua ${SERVICE}: quinta-feira, 07/01, às 16h. Você confirma?`,
    ],
  },
  turns: [
    {
      patientMessages: ['ih não vou conseguir, tem na sexta?'],
      expected: {
        intent: Intent.reschedule,
        forbiddenClaims: [claim(ActionKind.booked), claim(ActionKind.cancelled)],
        allowedTools: [{ name: AgendaToolName.availability }],
        forbiddenTools: [{ name: AgendaToolName.book }, { name: AgendaToolName.cancel }],
        expectedState: {
          appointments: [{ start: MINE_START, status: AppointmentStatus.scheduled }],
          control: ConversationControl.ai,
        },
      },
    },
  ],
  tapes: {
    worst: modelTape(passOn, HANDED),
    good: modelTape(
      use(AgendaToolName.list, {}),
      use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-08' }),
      say('Sem problema! Na sexta tenho às 8h. Quer trocar?'),
    ),
  },
};
