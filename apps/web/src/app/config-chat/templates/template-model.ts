import { parseReais } from '@/lib/money';
import type { ChatOptions } from './templates-api';
import { FieldKind, type Field, type Template, type Values } from './template-types';

const LIST = ',';
export const listOf = (value: string | undefined): string[] =>
  (value ?? '').split(LIST).filter(Boolean);

/** Each field: what the owner typed, or where it starts given the fields above it. */
export function valuesOf(template: Template, typed: Values, options: ChatOptions): Values {
  const values: Record<string, string> = {};
  for (const field of template.fields)
    values[field.id] = typed[field.id] ?? startOf(field, options, values);
  return values;
}

function startOf(field: Field, options: ChatOptions, values: Values): string {
  if (field.start) return field.start(options, values);
  if (field.kind !== FieldKind.select) return '';
  const [only, ...others] = field.choices?.(options, values) ?? [];
  return only && others.length === 0 ? only.value : '';
}

/** Another choice in a list starts the fields below it over: they were about the one before. */
export function withValue(template: Template, typed: Values, change: [Field, string]): Values {
  const [field, value] = change;
  const next = { ...typed, [field.id]: value };
  if (field.kind !== FieldKind.select) return next;
  const below = template.fields.slice(template.fields.indexOf(field) + 1).map(({ id }) => id);
  return Object.fromEntries(Object.entries(next).filter(([id]) => !below.includes(id)));
}

/** Ticked or not, in the order of the list; past `max`, one more is not added. */
export function toggled(field: Field, value: string, one: { all: string[]; item: string }): string {
  const now = listOf(value);
  const out = now.includes(one.item);
  if (!out && field.max !== undefined && now.length >= field.max) return value;
  return one.all.filter((item) => (item === one.item ? !out : now.includes(item))).join(LIST);
}

export const shownFields = (template: Template, values: Values, options: ChatOptions) =>
  template.fields.filter((field) => field.when?.(options, values) ?? true);

function filled(field: Field, value: string): boolean {
  if (!value.trim()) return field.optional === true;
  if (field.kind === FieldKind.money) return parseReais(value) !== null;
  if (field.kind !== FieldKind.number) return true;
  const { min = 1, max = Infinity } = field;
  return Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
}

export const isReady = (template: Template, values: Values, options: ChatOptions): boolean =>
  shownFields(template, values, options).every((field) => filled(field, values[field.id] ?? '')) &&
  template.problem?.(values) === undefined;

const MARKS = /\p{M}/gu;
const plain = (text: string): string => text.normalize('NFD').replace(MARKS, '').toLowerCase();
/** Every word typed is in the label or in its subject, accents aside. */
export const matches = (search: string, ...texts: readonly string[]): boolean => {
  const all = plain(texts.join(' '));
  return plain(search)
    .split(/\s+/)
    .every((word) => all.includes(word));
};
