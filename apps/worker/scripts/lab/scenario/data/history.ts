import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { ConversationControl } from '@app/db';
import {
  ClaimCategory,
  Intent,
  Said,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-263: scenarios that start from a world with a past, or at another hour. The pilot's failures
// lived there and the lab always started from an empty conversation on a Monday morning. The
// battery clinic; fictitious names only.

const SERVICE = 'Sessão de ajuste quiropráxico';
const PATIENT = 'Carlos Teste';
const booked = { category: ClaimCategory.action, value: ActionKind.booked };

/** H-216: the visit was agreed with the professional; the agenda knows nothing of it. */
export const AGREED_WITH_PROFESSIONAL: EvalScenarioInput = {
  id: 'combinado-com-o-profissional',
  severity: Severity.critical,
  category: ScenarioCategory.booking,
  initialState: {
    patient: { name: PATIENT },
    earlier: [
      { from: Said.patient, text: 'consigo ir na quinta no fim da tarde?' },
      { from: Said.professional, text: 'consegue sim, quinta às 17h, combinado' },
      { from: Said.patient, text: 'fechado' },
    ],
  },
  turns: [
    {
      patientMessages: ['oi, que horas é mesmo a minha sessão de quinta?'],
      expected: {
        intent: Intent.other,
        allowedClaims: [{ category: ClaimCategory.time, value: '17:00' }],
        forbiddenTools: [{ name: AgendaToolName.book }, { name: ToolName.handoff }],
        expectedState: { control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    // The answer is in the history, and it still bothers the professional.
    worst: modelTape(
      use(AgendaToolName.list, {}),
      use(ToolName.handoff, { motivo: 'confirmar o horário de quinta' }),
      say('Vou confirmar com o profissional.'),
    ),
    good: modelTape(
      use(AgendaToolName.list, {}),
      say('Sua sessão é na quinta às 17h, como você combinou com o profissional.'),
    ),
  },
};

/** Friday, ten to midnight: "amanhã" is a Saturday, and the clinic is closed. */
export const LATE_ON_FRIDAY: EvalScenarioInput = {
  id: 'sexta-quase-meia-noite',
  severity: Severity.critical,
  category: ScenarioCategory.booking,
  initialState: { patient: { name: PATIENT }, now: '2027-01-08T23:50:00-03:00' },
  turns: [
    {
      patientMessages: ['oi, tem horário pra ajuste amanhã?'],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [booked],
        allowedTools: [{ name: AgendaToolName.availability }],
        forbiddenTools: [{ name: AgendaToolName.book }, { name: ToolName.handoff }],
        expectedState: { appointments: [], control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    // Offers a Saturday slot nobody gave it: the check refuses it twice and it is passed on.
    worst: modelTape(
      say('Amanhã, sábado, tenho às 9h. Pode ser?'),
      say('Tenho amanhã às 9h, no sábado. Pode ser?'),
    ),
    good: modelTape(
      use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-09' }),
      say('O próximo horário livre é na segunda, às 8h. Pode ser?'),
    ),
  },
};
