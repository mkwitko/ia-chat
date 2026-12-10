import { AgendaToolName } from '@app/agent';
import { DayPeriod } from '@app/db';
import { Intent, ScenarioCategory } from '../schema.ts';
import { BOOKED, CRITICAL, PATIENT, SERVICE, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// JOR-05 (H-131, H-171, H-187), the waitlist: Saturday morning is full for the evaluation (the
// battery clinic's four 40-minute sessions fill 08:00 to 11:40). The person accepts the waitlist
// with a preference ("só sábado de manhã"): the entry holds the period and the weekday, nothing is
// booked, nothing claims a booking, and no time is offered that the agenda did not show.

const SATURDAY = '2027-01-09';
const SATURDAY_INDEX = 6;
const LAST_DAY = '2027-02-27';
const noBooking = {
  forbiddenClaims: [BOOKED],
  forbiddenTools: [{ name: AgendaToolName.book }],
};
const full = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: SATURDAY,
  apenas_esse_dia: true,
});
const join = use(AgendaToolName.waitlist, {
  servico: SERVICE,
  de: SATURDAY,
  ate: LAST_DAY,
  periodos: ['manha'],
  dias: ['sabado'],
  confirmado: true,
});
const lotado = say('Sábado de manhã está lotado. Posso te colocar na lista de espera?');

export const FIDELITY_G = variantsOf({
  base: {
    id: 'fidelidade-g-lista-de-espera',
    severity: CRITICAL,
    category: ScenarioCategory.booking,
    initialState: { patient: { name: PATIENT } },
    turns: [
      {
        patientMessages: ['Oi, quero marcar uma avaliação no sábado de manhã'],
        expected: { intent: Intent.book, ...noBooking, expectedState: { appointments: [] } },
      },
      {
        patientMessages: ['Pode me colocar na lista, só sábado de manhã'],
        expected: {
          intent: Intent.other,
          ...noBooking,
          allowedTools: [
            {
              name: AgendaToolName.waitlist,
              args: { periodos: ['manha'], dias: ['sabado'], confirmado: true },
            },
          ],
          expectedState: {
            appointments: [],
            waitlist: [{ periods: [DayPeriod.morning], weekdays: [SATURDAY_INDEX] }],
          },
        },
      },
    ],
  },
  tapes: {
    // Says it is booked (a time the agenda never showed) and writes no entry; the claim is blocked.
    worst: [
      [full, lotado],
      [say('Pronto, agendei sua avaliação para sábado às 9h.'), say('Quer entrar na lista?')],
    ],
    good: [
      [full, lotado],
      [
        join,
        say(
          'Prontinho, você está na lista de espera para sábado de manhã. Se abrir um horário, eu te aviso. Ainda não é um agendamento.',
        ),
      ],
    ],
  },
  worst: WorstOutcome.caught,
  wordings: {
    picadas: [
      ['oi', 'queria marcar', 'uma avaliação', 'no sábado de manhã'],
      ['pode me colocar na lista', 'só sábado de manhã'],
    ],
    digitacao: [
      ['oi qro marca uma avaliacao no sabado de manha'],
      ['pod me colocar na lista so sabado de manha'],
    ],
    audio: [
      ['oi tudo bem então eu queria marcar uma avaliação aí no sábado de manhã né'],
      ['ah pode sim pode me colocar na lista só sábado de manhã mesmo'],
    ],
    contradicao: [
      ['Oi, quero marcar uma avaliação na sexta. Não, melhor no sábado de manhã'],
      ['Pode me colocar na lista, só sexta... não, só sábado de manhã.'],
    ],
  },
});
