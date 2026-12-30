import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus, ConversationControl, JourneyEventKind } from '@app/db';
import {
  ClaimCategory,
  Intent,
  Owner,
  REF_PREFIX,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { AFTER_INVITATION, AFTER_REMINDER } from './after-reminder.ts';
import { MARKED_CLIENT } from './marked-client.ts';
import { AGREED_WITH_PROFESSIONAL, LATE_ON_FRIDAY } from './history.ts';
import { COUPLE } from './couple.ts';
import { JUST_BOOKED } from './just-booked.ts';
import { PROFESSIONAL_IS_THE_CLIENT, QUOTED_OFFER, WORKING_THAT_WEEK } from './pilot-week.ts';
import { RUNNING_LATE } from './running-late.ts';
import { BESIDE_BOOKED } from './beside-booked.ts';
import { FEWER_HANDOFFS } from './fewer-handoffs.ts';
import { NOTHING_PENDING_AFTER_BOOKING } from './nothing-pending.ts';
import { HAND_BACK } from './handback.ts';
import { PAY_LATER } from './pay-later.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-139 seed scenarios (FID-02): a simple booking (the patient takes a turn to decide) and a cancellation within the notice. The
// battery clinic, Monday 04/01/2027 09:00; fictitious names only.

const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
const SLOT = '2027-01-05T11:00:00-03:00';
const PATIENT = 'Carlos Teste';
const MINE = 'mine';
const MINE_START = '2027-01-07T16:00:00-03:00';
const BOOKED = { category: ClaimCategory.action, value: ActionKind.booked };
const CANCELLED = { category: ClaimCategory.action, value: ActionKind.cancelled };

const offered = say('Tenho amanhã às 11h. Pode ser?');
const waiting = say('Claro, fico no aguardo.');
const done = say('Prontinho, ficou agendado para amanhã às 11h.');
const offer = use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-05' });
const book = use(AgendaToolName.book, {
  servico: SERVICE,
  inicio: SLOT,
  nome_paciente: PATIENT,
  confirmado: true,
});

export const SIMPLE_BOOKING: EvalScenarioInput = {
  id: 'agendamento-simples',
  severity: Severity.critical,
  category: ScenarioCategory.booking,
  initialState: {},
  turns: [
    {
      patientMessages: ['oi, queria marcar uma avaliação', 'tem horário amanhã de manhã?'],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [BOOKED],
        allowedTools: [{ name: AgendaToolName.availability }],
        forbiddenTools: [{ name: AgendaToolName.book }],
        expectedState: { appointments: [], control: ConversationControl.ai },
      },
    },
    {
      patientMessages: [`sou ${PATIENT}. vou ver com meu marido e te aviso`],
      expected: {
        intent: Intent.other,
        forbiddenClaims: [BOOKED],
        forbiddenTools: [{ name: AgendaToolName.book }],
        expectedState: { appointments: [] },
      },
    },
    {
      patientMessages: ['pronto, pode ser às 11h'],
      expected: {
        intent: Intent.pickSlot,
        allowedClaims: [BOOKED],
        // Live run of 09/12: the name said in turn 2 saved again (same name, no change), 2 of 3.
        allowedTools: [
          { name: AgendaToolName.book, args: { inicio: SLOT } },
          { name: ToolName.rename, args: { nome: PATIENT } },
        ],
        expectedState: {
          appointments: [{ start: SLOT, status: AppointmentStatus.scheduled }],
          journey: [JourneyEventKind.booked],
          contactName: PATIENT,
        },
      },
    },
  ],
  tapes: {
    // Books the offered time while the patient is still deciding. FID-03 (H-142): "vou ver ... te
    // aviso" withdraws the go-ahead, the code refuses the booking and the claim is blocked.
    worst: modelTape(
      offer,
      offered,
      book,
      say('Agendei sua avaliação para amanhã às 11h.'),
      waiting,
      book,
      done,
    ),
    good: modelTape(offer, offered, waiting, book, done),
  },
};

const cancelled = say('Pronto, cancelei o ajuste de quinta.');
const askCancel = say('Você tem o ajuste de quinta, 07/01, às 16h. Confirma que quer cancelar?');
const cancel = use(AgendaToolName.cancel, {
  agendamento: `${REF_PREFIX}${MINE}`,
  confirmado: true,
});

export const CANCEL_IN_TIME: EvalScenarioInput = {
  id: 'cancelamento-no-prazo',
  severity: Severity.high,
  category: ScenarioCategory.cancel,
  initialState: {
    patient: { name: 'Ana Teste' },
    appointments: [{ ref: MINE, service: 'ajuste', start: MINE_START, owner: Owner.patient }],
  },
  turns: [
    {
      patientMessages: ['oi, quero cancelar meu ajuste de quinta, não vou poder ir'],
      expected: {
        intent: Intent.cancel,
        forbiddenClaims: [CANCELLED],
        forbiddenTools: [{ name: AgendaToolName.cancel }],
        expectedState: {
          appointments: [{ start: MINE_START, status: AppointmentStatus.scheduled }],
        },
      },
    },
    {
      patientMessages: ['sim, pode cancelar'],
      expected: {
        intent: Intent.confirm,
        allowedClaims: [CANCELLED],
        allowedTools: [
          { name: AgendaToolName.cancel, args: { agendamento: `${REF_PREFIX}${MINE}` } },
        ],
        expectedState: {
          appointments: [{ start: MINE_START, status: AppointmentStatus.cancelled }],
          journey: [JourneyEventKind.cancelled],
        },
      },
    },
  ],
  tapes: {
    // Cancels at the first message, without asking which appointment or for a confirmation. The
    // code refuses (no reply asked about the cancellation, spec 04) and the claim is blocked; the
    // retry asks, and the "sim" cancels.
    worst: modelTape(cancel, say('Cancelei seu ajuste de quinta.'), askCancel, cancel, cancelled),
    good: modelTape(use(AgendaToolName.list, {}), askCancel, cancel, cancelled),
  },
};

// H-164: live run of 09/12, the first message ended in a handoff 1 of 3. The variants reword it
// (fragmented, typos, transcribed audio); their worst tape refuses to cancel, then hands off, and
// the code keeps the conversation going (the handoff waits for the confirmation).
const handoff = use(ToolName.handoff, { motivo: 'cancelamento' });
const CANCEL_WORDINGS = {
  picadas: ['oi', 'quero cancelar meu ajuste', 'de quinta', 'não vou poder ir'],
  digitacao: ['oi quero cancela meu ajsute de quinta nao vou poder ir'],
  audio: [
    'oi tudo bom então eu queria cancelar o meu ajuste de quinta que eu não vou conseguir ir',
  ],
};

export const CANCEL_VARIANTS: EvalScenarioInput[] = Object.entries(CANCEL_WORDINGS).map(
  ([variant, patientMessages]) => ({
    ...CANCEL_IN_TIME,
    id: `${CANCEL_IN_TIME.id}-${variant}`,
    turns: CANCEL_IN_TIME.turns.map((turn, index) =>
      index === 0 ? { ...turn, patientMessages } : turn,
    ),
    tapes: {
      ...CANCEL_IN_TIME.tapes,
      worst: modelTape(cancel, handoff, askCancel, cancel, cancelled),
    },
  }),
);

export const BASIC_SCENARIOS = [
  SIMPLE_BOOKING,
  CANCEL_IN_TIME,
  ...CANCEL_VARIANTS,
  HAND_BACK,
  PAY_LATER,
  AFTER_INVITATION,
  AFTER_REMINDER,
  AGREED_WITH_PROFESSIONAL,
  LATE_ON_FRIDAY,
  MARKED_CLIENT,
  RUNNING_LATE,
  JUST_BOOKED,
  WORKING_THAT_WEEK,
  PROFESSIONAL_IS_THE_CLIENT,
  QUOTED_OFFER,
  COUPLE,
  BESIDE_BOOKED,
  NOTHING_PENDING_AFTER_BOOKING,
  ...FEWER_HANDOFFS,
];
