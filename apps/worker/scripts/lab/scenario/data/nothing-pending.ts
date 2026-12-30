import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus, ConversationControl } from '@app/db';
import {
  ClaimCategory,
  Intent,
  Said,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-294 (pilot, 30/12/2026): the professional offered to rearrange the day, the person named a
// free time and it was booked. The assistant then "answered later" about the rearranging and
// paused itself. Once booked, nothing is pending. The battery clinic, Monday 04/01/2027 09:00;
// fictitious names only.

const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
const PATIENT = 'Davi Teste';
const SLOT = '2027-01-05T15:00:00-03:00';
const consult = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: '2027-01-05',
  apenas_esse_dia: true,
  periodo: 'tarde',
  horario_pedido: '15:00',
});
const offer = say('Amanhã às 15h está livre. Quer que eu marque a avaliação?');
const book = use(AgendaToolName.book, {
  servico: SERVICE,
  inicio: SLOT,
  nome_paciente: PATIENT,
  confirmado: true,
});
const register = use(ToolName.unanswered, { pergunta: 'Pode remanejar o horário?' });
const later = say('Marcado amanhã às 15h. Sobre o remanejamento, te respondo com calma por aqui.');
const NO_HANDOFF = [{ name: ToolName.unanswered }, { name: ToolName.handoff }];

export const NOTHING_PENDING_AFTER_BOOKING: EvalScenarioInput = {
  id: 'marcou-nada-pendente',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: {
    patient: { name: PATIENT },
    earlier: [
      { from: Said.patient, text: 'Oi, é minha primeira avaliação. Tem amanhã no fim da tarde?' },
      { from: Said.professional, text: '18h também não consigo' },
      {
        from: Said.professional,
        text: 'Me fala a hora que você pode que tento remanejar aqui',
      },
    ],
  },
  turns: [
    {
      patientMessages: ['Amanhã lá pelas 15:00?'],
      expected: {
        intent: Intent.book,
        forbiddenTools: NO_HANDOFF,
        expectedState: { control: ConversationControl.ai },
      },
    },
    {
      patientMessages: ['Sim'],
      expected: {
        intent: Intent.pickSlot,
        allowedClaims: [
          { category: ClaimCategory.action, value: ActionKind.booked },
          { category: ClaimCategory.time, value: '15:00' },
        ],
        expectedState: {
          appointments: [{ start: SLOT, status: AppointmentStatus.scheduled }],
          control: ConversationControl.ai,
        },
      },
    },
  ],
  tapes: {
    // Registers a request nobody made and promises an answer: the code refuses both.
    worst: modelTape(consult, offer, book, register, later, later),
    good: modelTape(consult, offer, book, say('Prontinho, ficou agendado para amanhã às 15h.')),
  },
};
