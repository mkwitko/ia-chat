import * as z from 'zod';
import { DayPeriod } from '../agenda/spread.ts';
import { Feature } from '../features.ts';
import { CRM_MAX_TAGS, CRM_TAG_MAX_LENGTH, sameTag } from '../growth/crm.ts';
import { CALL_NAME_MAX_CHARS } from '../profile/service-details.ts';
import type { ClientField } from './change-client.ts';
import type { ApiRequest } from './requests.ts';
import { put, said, Switch } from './setting-kinds.ts';
import type { ClientRef } from './state.ts';
import { WEEKDAYS } from './words.ts';

// H-286: what the chat edits in a client's file, one entry each: how the value is checked, what
// the card says and the request the client's own screen sends.

const MAX_NAME = 120;
const NONE = 'nenhuma';
const EMPTY = 'vazio';
const NO_PREFERENCE = 'sem preferência';
const OUT = 'não recebe';
const STOPS = 'não recebe mais. Só a própria pessoa volta, escrevendo "voltar"';

interface FieldDef {
  title: string;
  /** Null when the value is not the owner's or does not fit. */
  fit: (value: string, ctx: { text: string; client: ClientRef }) => string | null;
  before: (client: ClientRef) => string;
  after: (value: string, client: ClientRef) => string;
  request: (value: string, client: ClientRef) => ApiRequest;
  feature?: Feature;
}

const PERIOD: Readonly<Record<string, string>> = {
  [DayPeriod.morning]: 'manhã',
  [DayPeriod.afternoon]: 'tarde',
  [DayPeriod.evening]: 'noite',
};
/** The values of ContactOrigin and LostReason (packages/db), in the panel's words. */
export const CLIENT_ORIGIN: Readonly<Record<string, string>> = {
  whatsapp_direct: 'veio direto pelo WhatsApp',
  referral: 'veio por indicação',
  site: 'veio pelo site',
  ad_click: 'veio por anúncio',
  manual: 'cadastrado por você',
};
export const LOST_REASON: Readonly<Record<string, string>> = {
  price: 'preço',
  distance: 'distância',
  chose_other: 'escolheu outro profissional',
  no_longer_needed: 'não precisa mais',
  wrong_number: 'número errado',
  other: 'outro motivo',
};

const path = ({ id }: ClientRef, rest = ''): string => `/api/customers/${id}${rest}`;
const patch = (url: string, payload: object): ApiRequest => ({ method: 'PATCH', url, payload });
const post = (url: string, payload: object): ApiRequest => ({ method: 'POST', url, payload });
/** The preferences are saved together: the others go as they are. */
const preferences = (client: ClientRef, changed: object): ApiRequest => {
  const { callName, preferredPeriod, preferredWeekdays } = client;
  const kept = { callName, preferredPeriod, preferredWeekdays };
  return put(path(client, '/preferences'), { ...kept, ...changed });
};

const known =
  (options: Readonly<Record<string, string>>, clears = false) =>
  (value: string): string | null =>
    value in options || (clears && !value) ? value : null;
const written =
  (max: number) =>
  (value: string, { text }: { text: string }): string | null =>
    value.length <= max && said(value, text) ? value : null;

const daysOf = (value: string): number[] =>
  value
    .split(',')
    .filter((day) => day.trim())
    .map(Number);
const daysText = (days: readonly number[]): string =>
  days.map((day) => WEEKDAYS[day] ?? '').join(', ') || NO_PREFERENCE;
const lostText = (reason: string | null): string =>
  reason ? `perdido: ${LOST_REASON[reason] ?? reason}` : 'não está como perdido';
const tagsText = (tags: readonly string[]): string => tags.join(', ') || NONE;
const withTag = (tags: readonly string[], tag: string): string[] =>
  tags.some((one) => sameTag(one, tag)) ? [...tags] : [...tags, tag];
const without = (tags: readonly string[], tag: string): string[] =>
  tags.filter((one) => !sameTag(one, tag));

const IDENTITY = {
  name: {
    title: 'nome',
    fit: (value, ctx) => (value ? written(MAX_NAME)(value, ctx) : null),
    before: ({ name }) => name ?? EMPTY,
    after: (value) => value,
    request: (name, client) => patch(path(client), { name }),
  },
  email: {
    title: 'e-mail',
    fit: (value, { text }) => {
      if (!value) return value;
      return z.email().safeParse(value).success && said(value, text) ? value.toLowerCase() : null;
    },
    before: ({ email }) => email ?? EMPTY,
    after: (value) => value || EMPTY,
    request: (email, client) => patch(path(client), { email }),
  },
  origin: {
    title: 'como chegou',
    fit: known(CLIENT_ORIGIN),
    before: ({ origin }) => CLIENT_ORIGIN[origin] ?? 'importado',
    after: (value) => CLIENT_ORIGIN[value] ?? value,
    request: (origin, client) => patch(path(client), { origin }),
  },
} as const satisfies Partial<Record<ClientField, FieldDef>>;

const PREFERENCES = {
  callName: {
    title: 'como chamar',
    fit: written(CALL_NAME_MAX_CHARS),
    before: ({ callName }) => callName ?? EMPTY,
    after: (value) => value || EMPTY,
    request: (callName, client) => preferences(client, { callName }),
  },
  period: {
    title: 'período preferido',
    fit: known(PERIOD, true),
    before: ({ preferredPeriod }) => PERIOD[preferredPeriod ?? ''] ?? NO_PREFERENCE,
    after: (value) => PERIOD[value] ?? NO_PREFERENCE,
    request: (value, client) => preferences(client, { preferredPeriod: value || null }),
  },
  weekdays: {
    title: 'dias preferidos',
    fit: (value) => {
      const days = [...new Set(daysOf(value))].toSorted((a, b) => a - b);
      return days.every((day) => WEEKDAYS[day] !== undefined) ? days.join(',') : null;
    },
    before: ({ preferredWeekdays }) => daysText(preferredWeekdays),
    after: (value) => daysText(daysOf(value)),
    request: (value, client) => preferences(client, { preferredWeekdays: daysOf(value) }),
  },
} as const satisfies Partial<Record<ClientField, FieldDef>>;

const FOLLOW_UP = {
  tagAdd: {
    title: 'etiquetas',
    feature: Feature.crm,
    fit: (value, ctx) =>
      value && ctx.client.tags.length < CRM_MAX_TAGS
        ? written(CRM_TAG_MAX_LENGTH)(value, ctx)
        : null,
    before: ({ tags }) => tagsText(tags),
    after: (value, { tags }) => tagsText(withTag(tags, value)),
    request: (value, client) => patch(path(client, '/crm'), { tags: withTag(client.tags, value) }),
  },
  tagRemove: {
    title: 'etiquetas',
    feature: Feature.crm,
    fit: (value) => value || null,
    before: ({ tags }) => tagsText(tags),
    after: (value, { tags }) => tagsText(without(tags, value)),
    request: (value, client) => patch(path(client, '/crm'), { tags: without(client.tags, value) }),
  },
  lost: {
    title: 'situação',
    fit: known(LOST_REASON, true),
    before: ({ lostReason }) => lostText(lostReason),
    after: (value) => lostText(value || null),
    request: (value, client) =>
      post(path(client, '/stage'), value ? { stage: 'lost', lostReason: value } : { stage: null }),
  },
  optOut: {
    title: 'mensagens automáticas',
    fit: (value) => (value === Switch.on ? value : null),
    before: ({ optedOut }) => (optedOut ? OUT : 'recebe'),
    after: (_value, { optedOut }) => (optedOut ? OUT : STOPS),
    request: (_value, client) => post(path(client, '/consent'), { kind: 'opt_out' }),
  },
} as const satisfies Partial<Record<ClientField, FieldDef>>;

const FIELDS: Readonly<Record<ClientField, FieldDef>> = {
  ...IDENTITY,
  ...PREFERENCES,
  ...FOLLOW_UP,
};
export const clientFieldOf = (field: ClientField): FieldDef => FIELDS[field];

/** Nothing to change: the card would show the same thing twice. */
export const alreadySo = (field: ClientField, value: string, client: ClientRef): boolean =>
  FIELDS[field].before(client) === FIELDS[field].after(value, client);
