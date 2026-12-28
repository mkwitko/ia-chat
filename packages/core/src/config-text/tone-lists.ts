import { SignatureMode, TONE_LIMITS, type ToneAnswers } from '../tone/tone.ts';
import { ToneField } from './change.ts';
import type { ConfigState } from './state.ts';

// H-288: the tone fields that hold a list (one more item) and the signature (two answers in one).

type Tone = ConfigState['tone'];

const LISTS: Readonly<Partial<Record<ToneField, { of: (tone: Tone) => string[]; max: number }>>> = {
  [ToneField.neverWord]: { of: ({ answers }) => answers.neverWords, max: TONE_LIMITS.words },
  [ToneField.expression]: { of: ({ answers }) => answers.expressions, max: TONE_LIMITS.words },
  [ToneField.example]: { of: ({ examples }) => examples, max: TONE_LIMITS.examples },
};
export const toneList = (field: ToneField, tone: Tone): string[] | undefined =>
  LISTS[field]?.of(tone);
/** Not there yet, and the list still has room. */
export function toneFits(field: ToneField, value: string, tone: Tone): boolean {
  const list = LISTS[field];
  if (!list) return true;
  const now = list.of(tone);
  return !now.includes(value) && now.length < list.max;
}

export const toneSignature = ({ signature, signatureName }: ToneAnswers): string =>
  signature === SignatureMode.name ? signatureName : '';

/** The tone with one field replaced, or one more item in its list. */
export function toneWith(field: ToneField, value: string, tone: Tone) {
  const { answers, examples } = tone;
  const more = [...(toneList(field, tone) ?? []), value];
  if (field === ToneField.example) return { ...tone, examples: [...examples, value] };
  if (field === ToneField.neverWord) return { ...tone, answers: { ...answers, neverWords: more } };
  if (field === ToneField.expression)
    return { ...tone, answers: { ...answers, expressions: more } };
  if (field !== ToneField.signature) return { ...tone, answers: { ...answers, [field]: value } };
  const signed =
    value === SignatureMode.none
      ? { signature: SignatureMode.none }
      : { signature: SignatureMode.name, signatureName: value };
  return { ...tone, answers: { ...answers, ...signed } };
}
