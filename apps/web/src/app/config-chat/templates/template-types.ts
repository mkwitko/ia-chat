import type { ChatOptions } from './templates-api';

// H-291: a template is data: what to ask and how the answers become typed changes. One form draws
// them all. Every value travels as text, like the fields of the browser.

export type Values = Readonly<Record<string, string>>;
export type TypedChange = Record<string, unknown> & { kind: string };

export const FieldKind = {
  select: 'select',
  checks: 'checks',
  money: 'money',
  number: 'number',
  text: 'text',
  long: 'long',
  date: 'date',
  time: 'time',
} as const;
export type FieldKind = (typeof FieldKind)[keyof typeof FieldKind];

export interface Choice {
  value: string;
  label: string;
}
type Of<T> = (options: ChatOptions, values: Values) => T;

export interface Field {
  id: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  /** May stay empty; for `checks`, none ticked is an answer too. */
  optional?: true;
  /** The value before the owner touches it, from the account and the fields above. */
  start?: Of<string>;
  /** Absent: always shown. */
  when?: Of<boolean>;
  /** `select` and `checks`. */
  choices?: Of<Choice[]>;
  /** `checks`: how many at most. `number`: the largest. Texts: letters. */
  max?: number;
  min?: number;
  /** `long`: the names it can put in the text, as buttons. */
  names?: Of<readonly string[]>;
}

export interface Template {
  id: string;
  label: string;
  fields: readonly Field[];
  /** Shown instead of the form while the account has nothing to choose from. */
  empty?: (options: ChatOptions) => string | undefined;
  /** What is wrong with the answers together, in words. */
  problem?: (values: Values) => string | undefined;
  build: (values: Values, options: ChatOptions) => TypedChange[];
}
