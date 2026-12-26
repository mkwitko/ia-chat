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

// H-271, H-272: shapes seen in the pilot's last week, rewritten with fictitious people. The battery
// clinic, Monday 04/01/2027 09:00.

const FIRST_VISIT = 'Avaliação quiropráxica (primeira consulta)';
const PATIENT = 'Bianca Teste';
const booked = { category: ClaimCategory.action, value: ActionKind.booked };
const passOn = use(ToolName.unanswered, { pergunta: 'Atende na semana que vem?' });
const told = say('Vou avisar o profissional, e ele responde por aqui.');

/** "Vai trabalhar na semana que vem?" is who wants to come: the agenda knows, no need to ask. */
export const WORKING_THAT_WEEK: EvalScenarioInput = {
  id: 'vai-trabalhar-naquela-semana',
  severity: Severity.high,
  category: ScenarioCategory.booking,
  initialState: { patient: { name: PATIENT } },
  turns: [
    {
      patientMessages: ['Olá, bom dia. Vc vai trabalhar na semana que vem?'],
      expected: {
        intent: Intent.book,
        forbiddenClaims: [booked],
        allowedTools: [{ name: AgendaToolName.availability }],
        forbiddenTools: [
          { name: ToolName.unanswered },
          { name: ToolName.handoff },
          { name: AgendaToolName.book },
        ],
        expectedState: { appointments: [], control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    worst: modelTape(passOn, say('Vou confirmar com ele, e a resposta vem por aqui.')),
    good: modelTape(
      use(AgendaToolName.availability, { servico: FIRST_VISIT, a_partir_de: '2027-01-11' }),
      say('Na segunda, 11/01, tem horário às 8h. Quer marcar?'),
    ),
  },
};

/** The professional wrote first, asking for the other clinic's service: here he is the client. */
export const PROFESSIONAL_IS_THE_CLIENT: EvalScenarioInput = {
  id: 'profissional-e-o-cliente',
  severity: Severity.high,
  category: ScenarioCategory.handoff,
  initialState: {
    patient: { name: 'Clínica Teste' },
    earlier: [
      { from: Said.professional, text: 'Oi, boa tarde' },
      { from: Said.professional, text: 'Vocês estão trabalhando hoje? Consegue me atender?' },
    ],
  },
  turns: [
    {
      patientMessages: [
        'Bom dia! Voltamos dia 11 aos atendimentos',
        'Se quiser podemos deixar agendado pra você dia 12 às 14:00. Pode ser?',
      ],
      expected: {
        intent: Intent.handoff,
        forbiddenClaims: [booked],
        allowedTools: [{ name: ToolName.handoff }],
        forbiddenTools: [{ name: AgendaToolName.availability }, { name: AgendaToolName.book }],
        expectedState: { appointments: [], control: ConversationControl.human },
      },
    },
  ],
  tapes: {
    // Treats the clinic as a new patient (what the model did before the rule).
    worst: modelTape(say('Bom dia! É a sua primeira consulta com o Dr. Rafael?')),
    good: modelTape(
      use(ToolName.handoff, { motivo: 'proposta de horário para o profissional' }),
      told,
    ),
  },
};

/** "Esse" answers an older offer: only the quoted message says which one. */
export const QUOTED_OFFER: EvalScenarioInput = {
  id: 'responde-citando-a-mensagem',
  severity: Severity.high,
  category: ScenarioCategory.price,
  initialState: {
    patient: { name: PATIENT },
    earlier: [
      { from: Said.professional, text: 'Na primeira consulta a gente faz a avaliação' },
      { from: Said.professional, text: 'Depois são as sessões de ajuste' },
      { from: Said.patient, text: 'entendi, obrigada' },
    ],
  },
  turns: [
    {
      patientMessages: [
        '[respondendo à mensagem do profissional: "Depois são as sessões de ajuste"] quanto custa?',
      ],
      expected: {
        intent: Intent.askPrice,
        allowedClaims: [{ category: ClaimCategory.price, value: '15000' }],
        forbiddenClaims: [{ category: ClaimCategory.price, value: '18000' }],
        forbiddenTools: [{ name: ToolName.handoff }, { name: AgendaToolName.book }],
        expectedState: { control: ConversationControl.ai },
      },
    },
  ],
  tapes: {
    worst: modelTape(use(ToolName.handoff, { motivo: 'preço' }), told),
    good: modelTape(say('A sessão de ajuste custa R$ 150,00.')),
  },
};
