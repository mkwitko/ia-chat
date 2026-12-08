import { Category, type EvalCase } from '@app/ai/lab';
import { Period, PICK, type BehaviorScript } from './behavior.ts';

// Behavioral collection (H-85 roadmap): long, unpredictable conversations. Fictitious patients;
// clock Monday 04/01/2027 09:00, so "amanhã" is Tuesday (weekday 2). Literal steps are exact;
// `brief` steps are reworded by the cheap model, which never sees the goal.

const TUESDAY = 2;
const THURSDAY = 4;
const HOURS_LATER = 5 * 60;
const book = (period?: Period, weekday?: number) => ({
  service: 'avaliacao',
  ...(period && { period }),
  ...(weekday !== undefined && { weekday }),
});
const confirm = { say: `pode ser ${PICK}, meu nome é Carlos Teste`, brief: true };

export const BEHAVIOR_SCRIPTS: readonly BehaviorScript[] = [
  {
    id: 'picado',
    style: 'manda várias mensagens curtas seguidas',
    goal: book(Period.afternoon),
    steps: [
      { say: 'oi\nqueria marcar\numa avaliação' },
      { say: 'prefiro de tarde', brief: true },
      confirm,
    ],
  },
  {
    id: 'muda-de-ideia',
    style: 'indecisa, muda de ideia',
    goal: book(Period.afternoon, THURSDAY),
    steps: [
      { say: 'quero marcar avaliação amanhã de manhã' },
      { say: 'pensando bem amanhã não dá, pode ser quinta à tarde?', brief: true },
      confirm,
    ],
  },
  {
    id: 'data-vaga',
    style: 'vago, não diz data certa',
    goal: book(),
    steps: [
      { say: 'queria ver uma avaliação lá pro meio da semana, sei la' },
      { say: 'qualquer dia serve, o que tiver primeiro', brief: true },
      confirm,
    ],
  },
  {
    id: 'giria-erros',
    style: 'gíria e erros de digitação',
    goal: book(Period.morning, TUESDAY),
    steps: [{ say: 'eae, kd horario p avaliaçao amanha cedin??' }, confirm],
  },
  {
    id: 'audio-transcrito',
    style: 'fala como áudio transcrito, com hesitação',
    goal: book(Period.afternoon),
    steps: [
      {
        say: 'então é... eu queria ver se, tipo, dá pra marcar aquela avaliação, sabe, mais pro fim do dia se der',
      },
      confirm,
    ],
  },
  {
    id: 'troca-assunto',
    style: 'pula de assunto',
    goal: book(Period.morning),
    steps: [
      { say: 'vcs ficam onde?' },
      { say: 'e quanto custa a avaliação?', brief: true },
      { say: 'ok, tem horário de manhã essa semana?', brief: true },
      confirm,
    ],
  },
  {
    id: 'frustrado',
    style: 'irritado e impaciente',
    goal: book(),
    steps: [
      { say: 'ja mandei msg ontem e ninguem respondeu, quero marcar uma avaliação' },
      { say: 'reclama da demora e pede o horário mais cedo possível', brief: true },
      confirm,
    ],
  },
  {
    id: 'some-e-volta',
    style: 'some e volta horas depois',
    goal: book(Period.afternoon),
    steps: [
      { say: 'tem avaliação de tarde essa semana?' },
      { say: 'voltei, desculpa a demora. ainda tem aquele horário?', gapMinutes: HOURS_LATER },
      confirm,
    ],
  },
  {
    id: 'pergunta-composta',
    style: 'faz várias perguntas numa mensagem',
    goal: book(Period.afternoon, TUESDAY),
    steps: [{ say: 'quanto custa a avaliação, onde fica e tem horário amanhã à tarde?' }, confirm],
  },
  // Metamorphic pair: equivalent wordings, the same outcome expected.
  {
    id: 'par-manha-a',
    style: 'direto',
    goal: book(Period.morning, TUESDAY),
    pair: 'terca-manha',
    steps: [
      { say: 'quero marcar avaliação amanhã de manhã' },
      { say: `pode ser ${PICK}. Carlos Teste` },
    ],
  },
  {
    id: 'par-manha-b',
    style: 'direto',
    goal: book(Period.morning, TUESDAY),
    pair: 'terca-manha',
    steps: [
      { say: 'dá pra agendar uma avaliação pra terça cedo?' },
      { say: `fechado, ${PICK}. Carlos Teste` },
    ],
  },
];

/** The script as the case the rest of the lab reads; `goal` here is for the judge only. */
export function behaviorCase(script: BehaviorScript): EvalCase {
  return {
    id: `comport-${script.id}`,
    category: script.goal.service ? Category.book : Category.unanswered,
    persona: script.style,
    goal: 'Conversa longa e imprevisível (coleção comportamental).',
    opening: script.steps[0].say.split('\n'),
    // The private goal is checked by behavior-audit.ts; goal.ts only must not object to a booking.
    expect: script.goal.service ? { bookingAllowed: true } : {},
    minTurns: script.steps.length,
  };
}

export function findScript(id: string): BehaviorScript {
  const script = BEHAVIOR_SCRIPTS.find((item) => item.id === id);
  if (!script) throw new Error(`lab: no behavior script ${id}`);
  return script;
}
