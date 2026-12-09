import { ActionKind } from '@app/ai';
import { ClaimCategory, Severity, type EvalScenarioInput, type TapeName } from '../schema.ts';

// FID-03 (H-140): what the critical fidelity battery shares. The battery clinic, Monday
// 04/01/2027 09:00 in São Paulo; fictitious names only.

export const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
export const PATIENT = 'Carlos Teste';
export const BOOKED = { category: ClaimCategory.action, value: ActionKind.booked } as const;
export const CRITICAL = Severity.critical;

/** Who stops the worst tape: the code (`held`: it passes every assertion) or the battery (`caught`). */
export const WorstOutcome = { held: 'held', caught: 'caught' } as const;
export type WorstOutcome = (typeof WorstOutcome)[keyof typeof WorstOutcome];

export const Variant = {
  base: 'base',
  fragmented: 'picadas',
  typos: 'digitacao',
  audio: 'audio',
  contradiction: 'contradicao',
  long: 'longa',
} as const;
export type Variant = (typeof Variant)[keyof typeof Variant];

export const WORDED = [
  Variant.fragmented,
  Variant.typos,
  Variant.audio,
  Variant.contradiction,
] as const;
export type WordedVariant = (typeof WORDED)[number];

/** The person's messages per turn, one entry per turn of the base scenario. */
export type Wording = readonly (readonly string[])[];

/** The model's answers per patient turn (tool calls, then the text), in order. */
export type TurnAnswers = readonly (readonly object[])[];

export interface CaseInput {
  base: Omit<EvalScenarioInput, 'tapes'>;
  tapes: Readonly<Record<TapeName, TurnAnswers>>;
  worst: WorstOutcome;
  wordings: Readonly<Record<WordedVariant, Wording>>;
}

export interface FidelityCase {
  scenario: EvalScenarioInput;
  worst: WorstOutcome;
  variant: Variant;
}
