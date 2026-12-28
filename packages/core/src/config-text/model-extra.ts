import {
  ChangeKind,
  MAX_ADDRESS,
  PlaceField,
  TONE_CHOICES,
  TONE_TEXT_LIMIT,
  ToneField,
  type Change,
} from './change.ts';
import { SignatureMode } from '../tone/tone.ts';
import type { Ctx, Raw } from './model.ts';
import { toneFits } from './tone-lists.ts';
import { digitsBacked, minutesInText, priceInText } from './numbers.ts';

// H-276: the kinds the settings chat added, checked like the first ones: numbers and names only
// from the owner's words.

const plain = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim();
const said = (value: string, text: string): boolean => plain(text).includes(plain(value));

export function serviceAdd(raw: Raw, { text, state }: Ctx): Change | null {
  const { serviceName: name, priceCents, durationMinutes } = raw;
  if (!name || priceCents === null || durationMinutes === null) return null;
  const known = state.services.some((one) => plain(one.name) === plain(name));
  if (known || !priceInText(priceCents, text) || !minutesInText(durationMinutes, text)) return null;
  return { kind: ChangeKind.serviceAdd, name, priceCents, durationMinutes };
}

export function place(raw: Raw, { text, state }: Ctx): Change | null {
  const { placeField: field, placeValue: value } = raw;
  if (!field || !value || !digitsBacked(value, text)) return null;
  // The arrival text hangs on the address: there is none to hang it on yet.
  if (field === PlaceField.arrival && !state.place?.address) return null;
  if (field === PlaceField.address && value.length > MAX_ADDRESS) return null;
  return { kind: ChangeKind.place, field, value };
}

export function nearVisits(raw: Raw): Change | null {
  return raw.enabled === null ? null : { kind: ChangeKind.nearVisits, enabled: raw.enabled };
}

const unsigned = (field: ToneField, value: string): boolean =>
  field === ToneField.signature && value === SignatureMode.none;

export function tone(raw: Raw, { text, state }: Ctx): Change | null {
  const { toneField: field, toneValue: value } = raw;
  if (!field || !value || !state.tone.professionalName) return null;
  const choices = TONE_CHOICES[field];
  const limit = TONE_TEXT_LIMIT[field] ?? 0;
  const written = value.length <= limit && (said(value, text) || unsigned(field, value));
  const ok = choices ? choices.includes(value) : written;
  if (!ok || !toneFits(field, value, state.tone)) return null;
  return { kind: ChangeKind.tone, field, value };
}
