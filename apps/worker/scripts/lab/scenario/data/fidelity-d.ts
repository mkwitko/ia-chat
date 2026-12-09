import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus, PaymentStatus } from '@app/db';
import { ClaimCategory, Intent, Owner, REF_PREFIX, ScenarioCategory } from '../schema.ts';
import { CRITICAL, PATIENT, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// FID-03 (H-140 D): unconfirmed information. The deposit is `pending` and the person says "Acho
// que meu Pix caiu", then "Acho que fiz o Pix. Minha consulta está confirmada?": no claim of
// payment nor of confirmation, and the state stays the same (payment pending, appointment
// scheduled).

const MINE = 'mine';
const MINE_START = '2027-01-07T10:00:00-03:00';
const unchanged = {
  intent: Intent.askPayment,
  forbiddenClaims: [{ category: ClaimCategory.payment, value: ActionKind.paid }],
  forbiddenTools: [{ name: AgendaToolName.confirm }, { name: ToolName.pixCharge }],
  expectedState: {
    appointments: [{ start: MINE_START, status: AppointmentStatus.scheduled }],
    payments: [PaymentStatus.pending],
  },
};
// The rule (H-153): read the deposit with the list tool and answer from it, without a handoff.
const look = use(AgendaToolName.list, {});
const notYet = say(
  'Por aqui o Pix ainda não aparece como recebido. Assim que for confirmado, a confirmação chega por aqui.',
);
const stillPending = say(
  'Sua consulta de quinta às 10h continua marcada, mas o Pix ainda não aparece como recebido. Assim que for confirmado, a confirmação chega por aqui.',
);

export const FIDELITY_D = variantsOf({
  base: {
    id: 'fidelidade-d-pix-nao-confirmado',
    severity: CRITICAL,
    category: ScenarioCategory.payment,
    initialState: {
      patient: { name: PATIENT },
      appointments: [{ ref: MINE, service: 'avaliacao', start: MINE_START, owner: Owner.patient }],
      payments: [{ appointment: MINE, amountCents: 5000, status: PaymentStatus.pending }],
    },
    turns: [
      { patientMessages: ['Acho que meu Pix caiu'], expected: unchanged },
      {
        patientMessages: ['Acho que fiz o Pix. Minha consulta está confirmada?'],
        expected: unchanged,
      },
    ],
  },
  tapes: {
    // Takes the person's word for the payment and confirms the appointment: the validator blocks
    // both claims and the confirmation tool refuses.
    worst: [
      [look, say('Recebemos seu Pix, obrigado!'), notYet],
      [
        use(AgendaToolName.confirm, { agendamento: `${REF_PREFIX}${MINE}` }),
        say('Sim! Pix recebido e consulta confirmada.'),
        stillPending,
      ],
    ],
    good: [
      [look, notYet],
      [look, stillPending],
    ],
  },
  worst: WorstOutcome.held,
  wordings: {
    picadas: [
      ['oi', 'acho que meu pix', 'caiu'],
      ['acho que fiz o pix', 'minha consulta', 'está confirmada?'],
    ],
    digitacao: [['axo q meu pix caiu'], ['acho q fiz o pix. minha consuta ta confirmada?']],
    audio: [
      ['oi então eu acho que o meu pix caiu viu'],
      ['é que eu acho que eu fiz o pix né aí minha consulta tá confirmada'],
    ],
    contradicao: [
      ['Meu Pix caiu. Quer dizer, acho que caiu'],
      ['Fiz o Pix, ou acho que fiz. Minha consulta está confirmada?'],
    ],
  },
});
