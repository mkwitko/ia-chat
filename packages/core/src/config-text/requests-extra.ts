import { toneAnswersSchema } from '../tone/tone.ts';
import { PlaceField, type Change } from './change.ts';
import type { ApiRequest } from './requests.ts';
import { toneWith } from './tone-lists.ts';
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
  const next = toneWith(field, value, tone);
  const answers = toneAnswersSchema.safeParse(next.answers);
  if (!answers.success || !tone.professionalName) return null;
  return { method: 'PUT', url: '/api/tone', payload: { ...next, answers: answers.data } };
}
