import { BookingInvite, EmojiUse, Formality, ReplyLength } from '../tone/tone.ts';
import { PlaceField, ToneField, type Change } from './change.ts';
import type { ConfigState } from './state.ts';

// H-276: before and after of the kinds the settings chat added, in the owner's words (pt-BR).

const EMPTY = 'vazio';

const TONE_TITLE: Readonly<Record<ToneField, string>> = {
  [ToneField.formality]: 'Jeito de falar',
  [ToneField.emoji]: 'Emojis',
  [ToneField.length]: 'Tamanho das respostas',
  [ToneField.bookingInvite]: 'Quando oferecer horários',
  [ToneField.greeting]: 'Cumprimento',
  [ToneField.farewell]: 'Despedida',
  [ToneField.neverWord]: 'Palavras que ele nunca usa',
};
const CHOICE_TEXT: Readonly<Record<string, string>> = {
  [Formality.formal]: 'formal',
  [Formality.informal]: 'informal',
  [EmojiUse.never]: 'nunca',
  [EmojiUse.sometimes]: 'de vez em quando',
  [EmojiUse.often]: 'com frequência',
  [ReplyLength.short]: 'curtas',
  [ReplyLength.explained]: 'mais explicadas',
  [BookingInvite.proactive]: 'logo que a pessoa mostra interesse',
  [BookingInvite.onRequest]: 'só quando a pessoa pedir',
};

export function place(change: Extract<Change, { kind: 'place' }>, state: ConfigState) {
  const address = change.field === PlaceField.address;
  const before = address ? state.place?.address : state.place?.arrivalInstructions;
  return {
    title: address ? 'Endereço' : 'Como chegar',
    before: before ?? EMPTY,
    after: change.value,
  };
}

export function tone(change: Extract<Change, { kind: 'tone' }>, state: ConfigState) {
  const { answers } = state.tone;
  const title = TONE_TITLE[change.field];
  if (change.field === ToneField.neverWord) {
    const before = answers.neverWords.join(', ');
    return {
      title,
      before: before || EMPTY,
      after: [before, change.value].filter(Boolean).join(', '),
    };
  }
  const current = answers[change.field];
  return {
    title,
    before: CHOICE_TEXT[current] ?? (current || EMPTY),
    after: CHOICE_TEXT[change.value] ?? change.value,
  };
}
