import { toneAnswersSchema } from '../tone/tone.ts';
import { PlaceField, ToneField, type Change } from './change.ts';
import type { ApiRequest } from './requests.ts';
import type { ConfigState } from './state.ts';

export function placeRequest(
  change: Extract<Change, { kind: 'place' }>,
  state: ConfigState,
): ApiRequest | null {
  const address = change.field === PlaceField.address ? change.value : state.place?.address;
  if (!address) return null;
  const arrivalInstructions =
    change.field === PlaceField.arrival ? change.value : (state.place?.arrivalInstructions ?? null);
  return { method: 'PUT', url: '/api/location', payload: { address, arrivalInstructions } };
}

/** The screen's own body with one answer replaced; null when the value is not one of the answers. */
export function toneRequest(
  { field, value }: Extract<Change, { kind: 'tone' }>,
  { tone }: ConfigState,
): ApiRequest | null {
  const changed =
    field === ToneField.neverWord
      ? { neverWords: [...tone.answers.neverWords, value] }
      : { [field]: value };
  const answers = toneAnswersSchema.safeParse({ ...tone.answers, ...changed });
  if (!answers.success || !tone.professionalName) return null;
  return { method: 'PUT', url: '/api/tone', payload: { ...tone, answers: answers.data } };
}
