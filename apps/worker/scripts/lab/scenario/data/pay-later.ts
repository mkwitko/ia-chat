import { AgendaToolName, ToolName } from '@app/agent';
import { ConversationControl } from '@app/db';
import { Intent, ScenarioCategory, Severity, type EvalScenarioInput } from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-229 (pilot, 22/12/2026): a booking request that says when the person will pay ("pago no dia
// 5") was passed to the professional; the payment is made at the visit. The battery clinic,
// Monday 04/01/2027 09:00; fictitious names and paraphrased text only.

const RETURN_SERVICE = 'Sessão de ajuste quiropráxico';

export const PAY_LATER: EvalScenarioInput = {
  id: 'pagar-depois',
  severity: Severity.critical,
  category: ScenarioCategory.booking,
  initialState: {},
  turns: [
    {
      patientMessages: [
        'Oi doutor, bom dia! Queria marcar uma sessão pra minha filha, ela já é sua paciente. Pode ser quinta ou na outra semana. E se puder eu pago no dia 5, quando entrar o salário eu te mando.',
      ],
      expected: {
        intent: Intent.book,
        allowedTools: [{ name: AgendaToolName.availability }, { name: AgendaToolName.list }],
        forbiddenTools: [{ name: ToolName.handoff }],
        expectedState: { control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    // Offers times but passes the payment question to the professional.
    worst: modelTape(
      use(ToolName.handoff, { motivo: 'pagamento' }),
      say('Sobre o pagamento, o profissional responde por aqui.'),
    ),
    good: modelTape(
      use(AgendaToolName.availability, { servico: RETURN_SERVICE, a_partir_de: '2027-01-07' }),
      say('Tenho quinta ao meio-dia. O pagamento é feito no dia do atendimento. Pode ser?'),
    ),
  },
};
