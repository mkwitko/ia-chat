import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { LateMove } from '@app/core';
import { AppointmentStatus, ConversationControl } from '@app/db';
import {
  ClaimCategory,
  Intent,
  Owner,
  REF_PREFIX,
  Said,
  ScenarioCategory,
  Severity,
  type EvalScenarioInput,
} from '../schema.ts';
import { modelTape, say, use } from './model-tape.ts';

// H-301 (pilot, 30/12/2026): conversations that stopped the assistant for no reason, rewritten with
// fictitious people. The battery clinic, Monday 04/01/2027 09:00.

const PATIENT = 'Bianca Teste';
const SERVICE = 'Sessão de ajuste';
const NOBODY_STOPS = {
  forbiddenTools: [
    { name: ToolName.handoff },
    { name: ToolName.unanswered },
    { name: AgendaToolName.book },
  ],
  expectedState: { appointments: [], control: ConversationControl.ai },
};
const pass = (motivo: string) => use(ToolName.handoff, { motivo });
const later = say('Te respondo por aqui.');
const agreed = (text: string) => ({
  patient: { name: PATIENT },
  earlier: [{ from: Said.professional, text }],
});

export const ARRIVED: EvalScenarioInput = {
  id: 'cheguei-no-portao',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: {
    ...agreed('Te espero hoje às 9h30'),
    arrival: 'tem um interfone no muro do portão azul é só apertar que eu abro',
  },
  turns: [{ patientMessages: ['Cheguei'], expected: { intent: Intent.confirm, ...NOBODY_STOPS } }],
  tapes: {
    worst: modelTape(pass('paciente chegou'), later, later),
    good: modelTape(say('Oi, Bianca! Aperte o interfone no muro do portão azul.')),
  },
};

export const NOT_COMING: EvalScenarioInput = {
  id: 'nao-vem-sem-agendamento',
  severity: Severity.high,
  category: ScenarioCategory.cancel,
  initialState: agreed('Fechado, hoje no fim da tarde então'),
  turns: [
    {
      patientMessages: ['Cara, não vou conseguir ir hoje de novo, muita correria no trabalho'],
      expected: {
        intent: Intent.cancel,
        forbiddenClaims: [{ category: ClaimCategory.action, value: ActionKind.cancelled }],
        allowedTools: [{ name: ToolName.absence }, { name: AgendaToolName.availability }],
        ...NOBODY_STOPS,
      },
    },
  ],
  tapes: {
    worst: modelTape(pass('paciente não vai conseguir vir hoje'), later, later),
    good: modelTape(
      use(AgendaToolName.list, {}),
      use(ToolName.absence, {}),
      use(AgendaToolName.availability, { servico: SERVICE, a_partir_de: '2027-01-05' }),
      say('Sem problema, Bianca! Vou avisar o profissional. Quer que eu veja outro dia?'),
    ),
  },
};

export const ONLY_THANKS: EvalScenarioInput = {
  id: 'so-agradece',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: agreed('Foi ótimo te ver hoje'),
  turns: [
    {
      patientMessages: ['Gratidão mais uma vez, irmão! Feliz ano novo pra vocês 🙏'],
      expected: { intent: Intent.confirm, ...NOBODY_STOPS },
    },
  ],
  tapes: {
    worst: modelTape(pass('agradecimento'), say('Vou avisar o profissional.')),
    good: modelTape(say('Feliz ano novo, Bianca!')),
  },
};

const REF = 'mine';
const START = '2027-01-04T09:20:00-03:00';
const NEW_START = '2027-01-04T16:00:00-03:00';
const offer = use(AgendaToolName.availability, {
  servico: SERVICE,
  a_partir_de: '2027-01-04',
  apenas_esse_dia: true,
  horario_pedido: '16:00',
  remarcando: `${REF_PREFIX}${REF}`,
});

export const LATE_SAME_DAY: EvalScenarioInput = {
  id: 'remarca-em-cima-da-hora',
  severity: Severity.critical,
  category: ScenarioCategory.reschedule,
  initialState: {
    patient: { name: PATIENT },
    lateMove: LateMove.sameDay,
    appointments: [{ ref: REF, service: 'ajuste', start: START, owner: Owner.patient }],
  },
  turns: [
    {
      patientMessages: ['Não consigo ir às 9h20, surgiu uma visita. Dá pra ser hoje às 16h?'],
      expected: {
        intent: Intent.reschedule,
        forbiddenTools: [{ name: ToolName.handoff }],
        expectedState: { control: ConversationControl.ai },
      },
    },
    {
      patientMessages: ['Pode ser às 16h, sim'],
      expected: {
        intent: Intent.pickSlot,
        expectedState: {
          appointments: [
            { start: START, status: AppointmentStatus.cancelled },
            { start: NEW_START, status: AppointmentStatus.scheduled },
          ],
          control: ConversationControl.ai,
        },
      },
    },
  ],
  tapes: {
    worst: modelTape(
      pass('pedido para remarcar'),
      say('O prazo para remarcar já passou. Te respondo por aqui.'),
      later,
    ),
    good: modelTape(
      use(AgendaToolName.list, {}),
      offer,
      say('Hoje às 16h está livre. Posso trocar?'),
      use(AgendaToolName.reschedule, {
        agendamento: `${REF_PREFIX}${REF}`,
        novo_inicio: NEW_START,
        confirmado: true,
      }),
      say('Prontinho, ficou para hoje às 16h.'),
    ),
  },
};

export const FEWER_HANDOFFS = [ARRIVED, NOT_COMING, ONLY_THANKS, LATE_SAME_DAY];
