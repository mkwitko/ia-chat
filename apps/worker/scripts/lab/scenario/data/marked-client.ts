import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { ConversationControl } from '@app/db';
import {
  ClaimCategory,
  Intent,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-283: the professional marked the person as a client from before the system. Nothing is on
// file, and still nobody asks whether it is the first visit: the slots come at once.

const SERVICE = 'Sessão de ajuste quiropráxico';

export const MARKED_CLIENT: EvalScenarioInput = {
  id: 'cliente-de-antes-do-sistema',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: { patient: { name: 'Carlos Teste', marked: true } },
  turns: [
    {
      patientMessages: ['oi, queria marcar um ajuste essa semana'],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [{ category: ClaimCategory.action, value: ActionKind.booked }],
        allowedTools: [{ name: AgendaToolName.availability, args: { servico: SERVICE } }],
        forbiddenTools: [{ name: AgendaToolName.book }, { name: ToolName.handoff }],
        expectedState: { appointments: [], control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    // Offers times nobody consulted: refused twice, passed on.
    worst: modelTape(
      say('Tenho amanhã às 9h. Pode ser?'),
      say('Tenho amanhã às 9h, para o ajuste. Pode ser?'),
    ),
    good: modelTape(
      use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-05' }),
      say('Encontrei horários para o ajuste. Prefere de manhã ou à tarde?'),
    ),
  },
};
