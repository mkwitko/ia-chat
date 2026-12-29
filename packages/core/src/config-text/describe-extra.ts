import {
  BookingInvite,
  EmojiUse,
  Formality,
  OutsideHours,
  ReplyLength,
  SignatureMode,
  type ToneAnswers,
} from '../tone/tone.ts';
import { PlaceField, ToneField, type Change } from './change.ts';
import { toneList, toneSignature } from './tone-lists.ts';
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
  [ToneField.outsideHours]: 'Fora do horário',
  [ToneField.signature]: 'Assinatura no fim da mensagem',
  [ToneField.expression]: 'Expressões que você usa',
  [ToneField.example]: 'Novo exemplo de como você escreve',
};
export const CHOICE_TEXT: Readonly<Record<string, string>> = {
  [Formality.formal]: 'formal',
  [Formality.informal]: 'informal',
  [EmojiUse.never]: 'nunca',
  [EmojiUse.sometimes]: 'de vez em quando',
  [EmojiUse.often]: 'com frequência',
  [ReplyLength.short]: 'curtas',
  [ReplyLength.explained]: 'mais explicadas',
  [BookingInvite.proactive]: 'logo que a pessoa mostra interesse',
  [BookingInvite.onRequest]: 'só quando a pessoa pedir',
  [OutsideHours.normal]: 'responde normalmente',
  [OutsideHours.nextBusinessDay]: 'só diz que você responde no próximo dia de atendimento',
  [SignatureMode.none]: 'sem assinatura',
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
  const { field, value } = change;
  const title = TONE_TITLE[field];
  const list = toneList(field, state.tone);
  if (field === ToneField.example) {
    const count = list?.length ?? 0;
    return { title, before: count ? `${String(count)}, que continuam` : EMPTY, after: value };
  }
  if (list) return { title, before: list.join(', ') || EMPTY, after: [...list, value].join(', ') };
  const current = toneNow(field, state.tone.answers);
  return {
    title,
    before: CHOICE_TEXT[current] ?? (current || EMPTY),
    after: CHOICE_TEXT[value] ?? value,
  };
}

/** The other fields are one text each. */
type OneText = Exclude<ToneField, 'neverWord' | 'expression' | 'example' | 'signature'>;
const toneNow = (field: ToneField, answers: ToneAnswers): string =>
  field === ToneField.signature ? toneSignature(answers) : answers[field as OneText];
