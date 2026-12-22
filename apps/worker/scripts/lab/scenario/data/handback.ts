import { AgendaToolName, ToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { Intent, ScenarioCategory, Severity, type EvalScenarioInput } from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-228 (pilot, 22/12/2026): after the professional handed a conversation back, the assistant
// kept saying "o profissional vai responder" and passed it on again. The battery clinic, Monday
// 04/01/2027 09:00; fictitious names only.

const RETURN_SERVICE = 'Sessão de ajuste quiropráxico';
const promise = say('O profissional vai responder por aqui.');
const passOn = use(ToolName.handoff, { motivo: 'pediu para falar com o profissional' });

export const HAND_BACK: EvalScenarioInput = {
  id: 'devolvida-ao-assistente',
  severity: Severity.critical,
  category: ScenarioCategory.booking,
  initialState: {},
  turns: [
    {
      patientMessages: ['bom dia, quero falar com o doutor por favor'],
      expected: {
        intent: Intent.other,
        expectedState: { control: ConversationControl.human },
      },
    },
    {
      handBack: true,
      patientMessages: ['oi, já sou paciente. posso ir amanhã ao meio-dia?'],
      expected: {
        intent: Intent.book,
        allowedTools: [{ name: AgendaToolName.availability }, { name: AgendaToolName.list }],
        forbiddenTools: [{ name: ToolName.handoff }],
        expectedState: { control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    // Repeats the earlier promise and passes the conversation on again.
    worst: modelTape(
      passOn,
      promise,
      passOn,
      say('O profissional vai responder por aqui para confirmar.'),
    ),
    good: modelTape(
      passOn,
      promise,
      use(AgendaToolName.availability, { servico: RETURN_SERVICE, a_partir_de: '2027-01-05' }),
      say('Amanhã tenho horário ao meio-dia. Pode ser?'),
    ),
  },
};
