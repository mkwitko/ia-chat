import type { ChatOptions } from './templates-api';
import { listOf } from './template-model';
import {
  FieldKind,
  type Field,
  type Template,
  type TypedChange,
  type Values,
} from './template-types';

// H-291: a form about single-value settings is only a list of keys: the value now, the answers of
// the closed ones and the check all come from the server's catalog (core's settings.ts).

export const SETTING = 'setting';
export const setting = (key: string, value: string) => ({ kind: SETTING, key, value });

type Extra = Partial<Omit<Field, 'id' | 'label'>>;
/** The key is the id of the field. */
export const settingField = (key: string, label: string, extra: Extra = {}): Field => ({
  id: key,
  label,
  kind: FieldKind.select,
  start: ({ settings }) => settings[key] ?? '',
  choices: ({ choices }) => choices[key] ?? [],
  ...extra,
});
export const settingText = (key: string, label: string, extra: Extra = {}): Field =>
  settingField(key, label, { kind: FieldKind.text, optional: true, ...extra });
export const settingChecks = (key: string, label: string, extra: Extra = {}): Field =>
  settingField(key, label, { kind: FieldKind.checks, optional: true, ...extra });

const sorted = (value: string): string =>
  listOf(value)
    .toSorted((one, other) => one.localeCompare(other))
    .join(',');
/** Only what the owner changed; ticking and unticking the same item is no change. */
export function changedSettings(
  fields: readonly Field[],
  values: Values,
  { settings }: ChatOptions,
): TypedChange[] {
  return fields.flatMap(({ id, kind }) => {
    const [value, now] = [(values[id] ?? '').trim(), settings[id] ?? ''];
    const same = kind === FieldKind.checks ? sorted(value) === sorted(now) : value === now;
    return same ? [] : [setting(id, value)];
  });
}

export const settingsTemplate = (one: Pick<Template, 'id' | 'label' | 'fields'>): Template => ({
  ...one,
  build: (values, options) => changedSettings(one.fields, values, options),
});

export const chosen =
  (id: string): NonNullable<Field['when']> =>
  (_, values) =>
    Boolean(values[id]);
