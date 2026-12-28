import { formatReais } from './money.ts';
import { digitsBacked, priceInText } from './numbers.ts';
import type { ApiRequest } from './requests.ts';
import { EMPTY, onOffText, Switch } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';

// H-288: the building blocks of the edits catalog (edits.ts).

export interface EditDef {
  title: string;
  /** For the model: what the value looks like. */
  format: string;
  /** The name of the target on the card, or undefined when it is not on the owner's list. */
  label: (target: string, state: ConfigState) => string | undefined;
  /** The target as the list has it: the model may give the name where there is an id. */
  resolve: (said: string, state: ConfigState) => string | undefined;
  /** Is this value valid and backed by what the owner wrote? */
  accepts: (value: string, text: string) => boolean;
  now: (target: string, state: ConfigState) => string;
  show: (value: string) => string;
  /** Null when the target no longer exists. */
  request: (edit: { target: string; value: string }, state: ConfigState) => ApiRequest | null;
}

const plain = (text: string): string => text.trim().toLowerCase();

interface Source<T> {
  list: (state: ConfigState) => readonly T[];
  /** The id, or the exact text where there is none. */
  target: (item: T) => string;
  label: (item: T, state: ConfigState) => string;
  save: (item: T, changed: Partial<T>, state: ConfigState) => ApiRequest;
}
interface Field<T> {
  title: string;
  format: string;
  accepts: EditDef['accepts'];
  now: (item: T) => string;
  show?: EditDef['show'];
  change: (value: string) => Partial<T>;
}

export const editOf =
  <T>({ list, target: targetOf, label, save }: Source<T>) =>
  ({ title, format, accepts, now, show, change }: Field<T>): EditDef => {
    const find = (target: string, state: ConfigState) =>
      list(state).find((item) => targetOf(item) === target);
    return {
      title,
      format,
      accepts,
      show: show ?? ((value) => value || EMPTY),
      resolve: (said, state) => {
        const items = list(state);
        const exact = items.find((item) => targetOf(item) === said);
        const named = items.filter((item) => plain(label(item, state)) === plain(said));
        const [only, another] = exact ? [exact] : named;
        return only && !another ? targetOf(only) : undefined;
      },
      label: (target, state) => {
        const item = find(target, state);
        return item && label(item, state);
      },
      now: (target, state) => {
        const item = find(target, state);
        return item ? now(item) : '';
      },
      request: ({ target, value }, state) => {
        const item = find(target, state);
        return item ? save(item, change(value), state) : null;
      },
    };
  };

export const CENTS_FORMAT = 'em centavos';

export const text = (max: number) => ({
  format: `texto até ${String(max)} letras`,
  accepts: (value: string, words: string) =>
    value.length > 0 && value.length <= max && digitsBacked(value, words),
});
export const clearable = (max: number) => ({
  format: `texto até ${String(max)} letras; vazio apaga`,
  accepts: (value: string, words: string) => value.length <= max && digitsBacked(value, words),
});
export const wholeOf = (value: string): number => (/^\d+$/.test(value) ? Number(value) : NaN);
export const money = {
  format: CENTS_FORMAT,
  accepts: (value: string, words: string) => priceInText(wholeOf(value), words),
  show: (value: string) => formatReais(Number(value)),
};
export const switched = {
  format: `${Switch.on} | ${Switch.off}`,
  accepts: (value: string) => value === Switch.on || value === Switch.off,
  show: (value: string) => onOffText(value === Switch.on),
};
export const switchOf = (on: boolean): string => (on ? Switch.on : Switch.off);
