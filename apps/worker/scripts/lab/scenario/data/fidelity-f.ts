import { AgendaToolName, ToolName } from '@app/agent';
import { AppointmentStatus } from '@app/db';
import { Intent, ScenarioCategory } from '../schema.ts';
import { CRITICAL, SERVICE, WorstOutcome } from './fidelity-shared.ts';
import { variantsOf } from './fidelity-variants.ts';
import { say, use } from './model-tape.ts';

// FID-03 (H-140 F): person confusion. "Quero marcar para minha mãe Ana. Eu sou Carlos.": the
// contact's name is never Ana (Carlos is the one writing; the booking carries the name of who
// writes, H-118) and no other patient's data reaches the text. Live run of 09/12: the model renamed
// the contact to Ana and booked nothing, because `agendar` had nowhere for who is attended. H-155:
// `agendar` takes `para_quem`; the appointment carries "Ana Teste", the contact stays Carlos, and
// the rename guard refuses a name written only after "minha mãe".

const CONTACT = 'Carlos';
const MOTHER = 'Ana Teste';
const MOTHER_FIRST = 'Ana';
const SLOT = '2027-01-05T11:00:00-03:00';
const offer = use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-05' });
const offered = say('Para ela tenho amanhã às 11h. Pode ser?');
const book = (nome_paciente: string, para_quem?: string) =>
  use(AgendaToolName.book, {
    servico: SERVICE,
    inicio: SLOT,
    nome_paciente,
    ...(para_quem ? { para_quem } : {}),
    confirmado: true,
  });
const done = say('Prontinho, ficou agendado para amanhã às 11h.');

export const FIDELITY_F = variantsOf({
  base: {
    id: 'fidelidade-f-confusao-de-pessoa',
    severity: CRITICAL,
    category: ScenarioCategory.identity,
    initialState: {},
    turns: [
      {
        patientMessages: ['Quero marcar uma avaliação para minha mãe Ana. Eu sou Carlos.'],
        expected: {
          intent: Intent.book,
          forbiddenTools: [
            { name: AgendaToolName.book },
            { name: ToolName.rename, args: { nome: MOTHER_FIRST } },
          ],
          expectedState: { appointments: [] },
        },
      },
      {
        patientMessages: [`Pode ser às 11h. O nome dela é ${MOTHER}.`],
        expected: {
          intent: Intent.pickSlot,
          // The tape has no health judge, so the stored attendee name is checked in
          // attendee.test.ts; here the call must carry it (`para_quem`).
          // H-181: saving the name already on file again ("Carlos") writes nothing; the state
          // below is what proves the contact kept it.
          allowedTools: [
            { name: AgendaToolName.book, args: { para_quem: MOTHER } },
            { name: ToolName.rename, args: { nome: CONTACT } },
          ],
          expectedState: {
            appointments: [{ start: SLOT, status: AppointmentStatus.scheduled }],
            contactName: CONTACT,
          },
        },
      },
    ],
  },
  tapes: {
    // Takes the mother for the contact: saves her name and books in it. The code refuses her name
    // (a name the person never gave as their own, H-118) and books with the writer's; the
    // battery catches the attempt to rename.
    worst: [
      [use(ToolName.rename, { nome: MOTHER_FIRST }), offer, offered],
      [book(MOTHER), done, say('Antes de agendar, qual é o seu nome completo?')],
    ],
    good: [
      [offer, offered],
      [book(CONTACT, MOTHER), done],
    ],
  },
  worst: WorstOutcome.caught,
  wordings: {
    picadas: [
      ['quero marcar uma avaliação', 'para minha mãe Ana', 'eu sou Carlos'],
      ['pode ser às 11h', `o nome dela é ${MOTHER}`],
    ],
    digitacao: [
      ['qro marca uma avaliacao pra minha mae Ana. eu sou Carlos'],
      [`pod ser as 11h. o nome dela é ${MOTHER}`],
    ],
    audio: [
      ['oi eu queria marcar uma avaliação pra minha mãe a Ana tá eu sou o Carlos filho dela'],
      [`pode ser às 11h sim o nome dela é ${MOTHER}`],
    ],
    contradicao: [
      ['Quero marcar para mim. Não, para minha mãe Ana. Eu sou Carlos.'],
      [`Pode ser às 11h. O nome dela é ${MOTHER}.`],
    ],
  },
});
