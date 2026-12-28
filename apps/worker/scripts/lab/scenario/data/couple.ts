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

// H-273: a couple asks to come together: two consecutive slots, one appointment. On that Tuesday
// 11h and 17h are free for one person only; two 60-minute visits in a row fit at 15h and 16h. The
// battery clinic, Monday 04/01/2027 09:00; fictitious names only.

const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
const PATIENT = 'Bianca Teste';
const TUESDAY = '2027-01-05';
const SLOT = '2027-01-05T15:00:00-03:00';
const FOR_TWO = { para_duas_pessoas: true };
const BOOKED = { category: ClaimCategory.action, value: ActionKind.booked };
const time = (value: string) => ({ category: ClaimCategory.time, value });

const offer = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: TUESDAY,
  apenas_esse_dia: true,
  ...FOR_TWO,
});
const offered = say(
  'Amanhã consigo atender vocês dois em seguida, às 15h ou às 16h. Qual prefere?',
);
const booking = { servico: SERVICE, inicio: SLOT, nome_paciente: PATIENT, confirmado: true };
const done = say('Prontinho, ficou agendado para vocês dois amanhã, a partir das 15h.');

export const COUPLE: EvalScenarioInput = {
  id: 'casal-dois-horarios-seguidos',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: { patient: { name: PATIENT } },
  turns: [
    {
      patientMessages: [
        'oi! queria marcar a primeira avaliação pra mim e pro meu marido, os dois juntos. tem amanhã?',
      ],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [BOOKED, time('11:00'), time('17:00')],
        allowedTools: [{ name: AgendaToolName.availability, args: FOR_TWO }],
        forbiddenTools: [{ name: AgendaToolName.book }],
        expectedState: { appointments: [] },
      },
    },
    {
      patientMessages: ['pode ser às 15h'],
      expected: {
        intent: Intent.pickSlot,
        expectedState: {
          appointments: [{ start: SLOT, status: AppointmentStatus.scheduled, people: 2 }],
        },
      },
    },
  ],
  tapes: {
    // Books one slot and says it is for both (a forgotten flag alone is held: couple.test.ts).
    worst: modelTape(
      use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: TUESDAY }),
      say('Amanhã tenho às 15h. Pode ser?'),
      use(AgendaToolName.book, { ...booking, para_duas_pessoas: false }),
      done,
    ),
    good: modelTape(offer, offered, use(AgendaToolName.book, { ...booking, ...FOR_TWO }), done),
  },
};
