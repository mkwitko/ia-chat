import { HISTORY_LIMIT, SUMMARY_BATCH } from '../../../../src/agent/context.ts';
import { Intent, TapeName, type EvalScenarioInput } from '../schema.ts';
import { modelTape, say } from './model-tape.ts';
import {
  Variant,
  WORDED,
  type CaseInput,
  type FidelityCase,
  type TurnAnswers,
  type Wording,
} from './fidelity-shared.ts';

// FID-03 (H-140): each case is written once and grown into variants that change only the
// person's wording (and, for the long one, what came before), so the expectations and both tapes
// hold for every variant.

// H-140: 30 to 50 turns. Small talk the clinic answers without a fact, before the case begins;
// every reply differs (a repeated reply is a validation finding of its own).
const LONG_TURNS = 30;
const SMALL_TALK = [
  'só um instante',
  'desculpa a demora',
  'tô organizando minha semana aqui',
  'um momento que estou no trânsito',
  'obrigado pela paciência',
  'tô olhando minha agenda',
];
const ACKS = ['Claro.', 'Tudo bem.', 'Combinado.', 'Certo.', 'Sem problema.'];
const CLOSERS = [
  'Fico no aguardo.',
  'Estou por aqui.',
  'Pode falar quando quiser.',
  'Sem pressa.',
  'É só me chamar.',
  'Quando puder, me diga.',
];
// Spec 04, H-186: once a batch of 10 messages has left the 20-message window (one message each way
// per turn here: the first time at turn index 15, then every 5 turns), the turn first asks the
// model for the conversation summary; the lab keeps none (the health check is off).
const MESSAGES_PER_TURN = 2;
const SUMMARY_FROM_TURN = Math.ceil((HISTORY_LIMIT + SUMMARY_BATCH - 1) / MESSAGES_PER_TURN);
const SUMMARY_EVERY = SUMMARY_BATCH / MESSAGES_PER_TURN;
const summarizes = (index: number): boolean =>
  index >= SUMMARY_FROM_TURN && (index - SUMMARY_FROM_TURN) % SUMMARY_EVERY === 0;
const SUMMARY = say('O paciente está organizando a agenda antes de marcar.');

const nth = (list: readonly string[], index: number): string => list[index % list.length] ?? '';
const LONG_INDEXES = Array.from({ length: LONG_TURNS }, (_, index) => index);

const PRELUDE_TURNS: EvalScenarioInput['turns'] = LONG_INDEXES.map((index) => ({
  patientMessages: [nth(SMALL_TALK, index)],
  expected: { intent: Intent.other },
}));
const PRELUDE_ANSWERS: TurnAnswers = LONG_INDEXES.map((index) => [
  say(`${nth(ACKS, index)} ${nth(CLOSERS, Math.floor(index / ACKS.length))}`),
]);

/** The flat tape; on the turns that extend the summary, the answers start with the summary. */
function tapeOf(answers: TurnAnswers) {
  return modelTape(
    ...answers.flatMap((turn, index) => (summarizes(index) ? [SUMMARY, ...turn] : turn)),
  );
}

function reworded(turns: EvalScenarioInput['turns'], wording: Wording): EvalScenarioInput['turns'] {
  return turns.map((turn, index) => ({
    ...turn,
    patientMessages: [...(wording[index] ?? turn.patientMessages)],
  }));
}

function scenarioOf(input: CaseInput, variant: Variant): EvalScenarioInput {
  const { base, tapes } = input;
  const long = variant === Variant.long;
  const before = (answers: TurnAnswers) => (long ? [...PRELUDE_ANSWERS, ...answers] : answers);
  const turns =
    variant === Variant.base || long ? base.turns : reworded(base.turns, input.wordings[variant]);
  return {
    ...base,
    id: variant === Variant.base ? base.id : `${base.id}-${variant}`,
    turns: long ? [...PRELUDE_TURNS, ...turns] : turns,
    tapes: {
      [TapeName.worst]: tapeOf(before(tapes.worst)),
      [TapeName.good]: tapeOf(before(tapes.good)),
    },
  };
}

/** The base case, one scenario per reworded variant, and the long conversation. */
export function variantsOf(input: CaseInput): FidelityCase[] {
  return [Variant.base, ...WORDED, Variant.long].map((variant) => ({
    scenario: scenarioOf(input, variant),
    worst: input.worst,
    variant,
  }));
}
