import { minutesInText, numberInText } from './numbers.ts';
import type { ApiRequest } from './requests.ts';
import type { ConfigState } from './state.ts';

// H-277: the building blocks of the settings catalog (settings.ts). A value travels as text; each
// block knows how to check it against the owner's words, show it and save it.

export interface SettingDef {
  title: string;
  /** For the model: what the value looks like. */
  format: string;
  /** The answers of a closed list, for the fields of a template (H-291). */
  options?: Readonly<Record<string, string>>;
  /** Is this value valid and backed by what the owner wrote? */
  accepts: (value: string, text: string) => boolean;
  /** The value now, in the same form as `value`; empty when there is none. */
  current: (state: ConfigState) => string;
  /** The value in the owner's language. */
  show: (value: string) => string;
  request: (value: string, state: ConfigState) => ApiRequest;
  /** What else saving does, shown with the new value. */
  note?: ((state: ConfigState) => string) | undefined;
  noteFor?: ((value: string) => string) | undefined;
  /** False when the account cannot take this setting yet: only its screen can. */
  ready?: ((state: ConfigState) => boolean) | undefined;
}

type Save = SettingDef['request'];
type Current = SettingDef['current'];
interface Basics {
  title: string;
  current: Current;
  request: Save;
  note?: SettingDef['note'];
}

export const put = (url: string, payload: object): ApiRequest => ({ method: 'PUT', url, payload });

export const EMPTY = 'vazio';
const LIST = ',';
const itemsOf = (value: string): string[] =>
  value
    .split(LIST)
    .map((item) => item.trim())
    .filter(Boolean);

export const Switch = { on: 'on', off: 'off' } as const;
const SWITCH_TEXT: Readonly<Record<string, string>> = {
  [Switch.on]: 'ligado',
  [Switch.off]: 'desligado',
};

export const onOffText = (on: boolean): string => SWITCH_TEXT[on ? Switch.on : Switch.off] ?? '';

/** One of a closed list. */
export function choice(options: Readonly<Record<string, string>>, basics: Basics): SettingDef {
  const keys = Object.keys(options);
  return {
    ...basics,
    options,
    format: listing(options).join(' | '),
    accepts: (value) => keys.includes(value),
    show: (value) => options[value] ?? EMPTY,
  };
}

export const onOff = (basics: Basics): SettingDef => choice(SWITCH_TEXT, basics);

const listing = (options: Readonly<Record<string, string>>): string[] =>
  Object.entries(options).map(([key, label]) => `${key} (${label})`);

/** Any of a closed list, as the whole new list. */
export function choices(options: Readonly<Record<string, string>>, basics: Basics): SettingDef {
  const keys = Object.keys(options);
  return {
    ...basics,
    options,
    format: `a lista nova inteira, separada por vírgula, de: ${listing(options).join(', ')}`,
    accepts: (value) => itemsOf(value).every((item) => keys.includes(item)),
    show: (value) =>
      itemsOf(value)
        .map((item) => options[item] ?? item)
        .join(', ') || EMPTY,
  };
}

interface Range {
  min: number;
  max: number;
  unit: string;
}

const isWholeIn = (value: number, { min, max }: Range): boolean =>
  Number.isInteger(value) && value >= min && value <= max;

export function count(range: Range, basics: Basics): SettingDef {
  return {
    ...basics,
    format: `número de ${range.unit}, de ${String(range.min)} a ${String(range.max)}`,
    accepts: (value, text) => isWholeIn(Number(value), range) && numberInText(Number(value), text),
    show: (value) => (value ? `${value} ${range.unit}` : EMPTY),
  };
}

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1_440;
const plural = (amount: number, one: string, many: string) =>
  `${String(amount)} ${amount === 1 ? one : many}`;

/** "2 dias", "24 horas", "90 min": the largest whole unit that says it plainly. */
export function spanText(minutes: number): string {
  if (minutes > MINUTES_PER_DAY && minutes % MINUTES_PER_DAY === 0)
    return plural(minutes / MINUTES_PER_DAY, 'dia', 'dias');
  if (minutes > 0 && minutes % MINUTES_PER_HOUR === 0)
    return plural(minutes / MINUTES_PER_HOUR, 'hora', 'horas');
  return `${String(minutes)} min`;
}

export interface SpanRules {
  min: number;
  max: number;
  /** How many spans the list may hold; `optional` lets it be empty. */
  most: number;
  none: string;
}

/** One or more spans of time, in minutes. */
export function spans(rules: SpanRules, basics: Basics): SettingDef {
  const range = { ...rules, unit: '' };
  const many = rules.most > 1 ? `, até ${String(rules.most)}, separados por vírgula` : '';
  return {
    ...basics,
    format: `em minutos${many}; vazio = ${rules.none}`,
    accepts: (value, text) => {
      const items = itemsOf(value).map(Number);
      const unique = new Set(items).size === items.length;
      const valid = items.every((one) => isWholeIn(one, range) && minutesInText(one, text));
      return unique && valid && items.length <= rules.most;
    },
    show: (value) =>
      itemsOf(value)
        .map((one) => spanText(Number(one)))
        .join(', ') || rules.none,
  };
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HALF_DAY = 12;
const HALF_HOUR = 30;
const TIME_WIDTH = 2;
const clock = (value: string) => {
  if (!CLOCK.test(value)) return null;
  const [hour = 0, minute = 0] = value.split(':').map(Number);
  return { hour, minute };
};
export const minuteOfDay = (value: string): number => {
  const at = clock(value);
  return at ? at.hour * MINUTES_PER_HOUR + at.minute : 0;
};
export const clockText = (minute: number): string =>
  [Math.floor(minute / MINUTES_PER_HOUR), minute % MINUTES_PER_HOUR]
    .map((part) => String(part).padStart(TIME_WIDTH, '0'))
    .join(':');

/** A time of day the owner said, "7h30" or "8 da noite". */
export function timeOfDay(basics: Basics): SettingDef {
  return {
    ...basics,
    format: 'HH:MM, 24 h',
    accepts: (value, text) => {
      const at = clock(value);
      const hourSaid =
        at !== null && [at.hour, at.hour - HALF_DAY].some((hour) => numberInText(hour, text));
      return hourSaid && (at.minute % HALF_HOUR === 0 || numberInText(at.minute, text));
    },
    show: (value) => value,
  };
}

const plain = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim();
export const said = (value: string, text: string): boolean => plain(text).includes(plain(value));

/** The owner's own words, word for word (a name). */
export function name(max: number, basics: Basics): SettingDef {
  return {
    ...basics,
    format: `as palavras dele, até ${String(max)} letras`,
    accepts: (value, text) => value.length > 0 && value.length <= max && said(value, text),
    show: (value) => value || EMPTY,
  };
}
