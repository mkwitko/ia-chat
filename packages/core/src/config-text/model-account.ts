import * as z from 'zod';
import { DiscountKind, discountValueError } from '../discounts.ts';
import { Feature } from '../features.ts';
import { PLAYBOOK_MAX_STEP_CHARS, PLAYBOOK_MAX_STEPS } from '../playbook/playbook.ts';
import { parseBusinessProfile, PROFILE_LIMITS } from '../profile/business-profile.ts';
import { SERVICE_DETAIL_MAX_CHARS } from '../profile/service-details.ts';
import { Removable, ServiceDetail } from './change-account.ts';
import { ClientField } from './change-client.ts';
import type { Change } from './change.ts';
import { EDIT_KEYS, editDef } from './edits.ts';
import { MESSAGE_KEYS, messageAccepts } from './message-texts.ts';
import type { Ctx, Raw } from './model.ts';
import { digitsBacked, numberInText, priceInText } from './numbers.ts';
import { exists } from './removable.ts';
import { said, Switch } from './setting-kinds.ts';
import { SETTING_KEYS, settingOf } from './settings.ts';
import { serviceIdsAfter } from './who-does.ts';
import { whose } from './whose.ts';
import { windowsAreValid } from './windows.ts';

// H-277: how the code accepts the changes that make the chat complete. Same rule as the others:
// numbers from the owner's words, ids and names from the owner's lists, doubt means no card.

export const accountFields = {
  professionalId: z
    .string()
    .nullable()
    .describe('de quem é a agenda ou o serviço: o id exato da lista'),
  setting: z.enum(SETTING_KEYS).nullable(),
  feature: z.enum(Feature).nullable(),
  message: z.enum(MESSAGE_KEYS).nullable(),
  detail: z.enum(ServiceDetail).nullable(),
  value: z
    .string()
    .nullable()
    .describe(
      'setting, edit, message, playbook_add, service_detail, place_add, client_edit, talk_reply: o valor ou texto novo',
    ),
  percent: z.int().nullable().describe('discount_add em porcentagem'),
  sessions: z.int().nullable().describe('package_add, client_package: quantas sessões'),
  condition: z.string().nullable().describe('discount_add: a condição, nas palavras dele'),
  remove: z.enum(Removable).nullable(),
  edit: z.enum(EDIT_KEYS).nullable().describe('edit: o campo que muda'),
  clients: z
    .array(z.string())
    .nullable()
    .describe(
      'client_*, visit_*, waitlist_leave, talk_*, charge_*: os nomes ou telefones como ele escreveu, um por item',
    ),
  newPhone: z
    .string()
    .nullable()
    .describe('visit_book: o telefone de quem ainda não é cliente, como ele escreveu'),
  clientField: z.enum(ClientField).nullable().describe('client_edit: o que muda'),
  target: z
    .string()
    .nullable()
    .describe('remove, edit: o id exato, ou o texto exato se não tem id'),
};

type Build = (raw: Raw, ctx: Ctx) => Change | null;

const setting: Build = ({ setting: key, value }, { text, state }) => {
  if (!key || value === null) return null;
  const { ready, accepts } = settingOf(key);
  const ok = (ready?.(state) ?? true) && accepts(value.trim(), text);
  return ok ? { kind: 'setting', key, value: value.trim() } : null;
};

const edit: Build = ({ edit: field, target: named, value }, { text, state }) => {
  if (!field || !named || value === null) return null;
  const def = editDef(field);
  const target = def.resolve(named, state);
  return target !== undefined && def.accepts(value.trim(), text)
    ? { kind: 'edit', field, target, value: value.trim() }
    : null;
};

const whoDoes: Build = ({ professionalId, serviceId, enabled }, { state }) => {
  if (!professionalId || !serviceId || enabled === null) return null;
  const change = { kind: 'who_does', professionalId, serviceId, enabled } as const;
  return serviceIdsAfter(change, state) ? change : null;
};

const feature: Build = ({ feature: key, enabled }, { state }) => {
  const known = state.features.find((one) => one.feature === key);
  return known && enabled !== null && (known.included || !enabled)
    ? { kind: 'feature', feature: known.feature, enabled }
    : null;
};

const message: Build = ({ message: key, value }, { text }) =>
  key && value !== null && messageAccepts(key, value.trim(), text)
    ? { kind: 'message', key, text: value.trim() }
    : null;

const playbookAdd: Build = ({ value }, { text, state }) => {
  const fits = state.playbook.length < PLAYBOOK_MAX_STEPS;
  const ok = value && value.length <= PLAYBOOK_MAX_STEP_CHARS && digitsBacked(value, text);
  return ok && fits ? { kind: 'playbook_add', text: value } : null;
};

const SWITCHES: readonly string[] = Object.values(Switch);
const serviceDetail: Build = ({ serviceId, detail: field, value }, { text, state }) => {
  if (!serviceId || !field || value === null) return null;
  if (!state.services.some((one) => one.id === serviceId)) return null;
  const checks: Partial<Record<ServiceDetail, boolean>> = {
    [ServiceDetail.visibleToPatient]: SWITCHES.includes(value),
    [ServiceDetail.name]: value.length > 0 && said(value, text),
  };
  const ok =
    checks[field] ?? (value.length <= SERVICE_DETAIL_MAX_CHARS && digitsBacked(value, text));
  return ok ? { kind: 'service_detail', serviceId, field, value } : null;
};

const discountAdd: Build = (raw, { text, state }) => {
  const { percent, priceCents, serviceId, condition } = raw;
  if ((percent === null) === (priceCents === null)) return null;
  if (serviceId !== null && !state.services.some((one) => one.id === serviceId)) return null;
  if (condition && !digitsBacked(condition, text)) return null;
  const discount = percent === null ? DiscountKind.fixed : DiscountKind.percent;
  const value = percent ?? priceCents ?? 0;
  const backed = percent === null ? priceInText(value, text) : numberInText(value, text);
  if (!backed || discountValueError(discount, value) !== null) return null;
  return { kind: 'discount_add', serviceId, discount, value, condition: condition ?? null };
};

const packageAdd: Build = ({ serviceName: name, priceCents, sessions }, { text, state }) => {
  if (!name || priceCents === null || !priceInText(priceCents, text)) return null;
  if (sessions !== null && !numberInText(sessions, text)) return null;
  const { packages } = parseBusinessProfile(state.profile.businessProfile);
  const known = packages.some((one) => one.name === name);
  if (known || packages.length >= PROFILE_LIMITS.packages || !digitsBacked(name, text)) return null;
  return { kind: 'package_add', name, priceCents, ...(sessions === null ? {} : { sessions }) };
};

const placeAdd: Build = ({ serviceName: name, value }, { text }) =>
  name && value && digitsBacked(value, text) ? { kind: 'place_add', name, address: value } : null;

const dateHours: Build = (raw, { state }) => {
  const { fromDay: date, windows } = raw;
  const agenda = whose(raw, state);
  if (!agenda || !date || date < state.today || !windows?.length) return null;
  return windowsAreValid(windows) ? { kind: 'date_hours', date, windows, ...agenda } : null;
};

const onRequest: Build = (raw, { state }) => {
  const { weekday, fromDay: date, enabled } = raw;
  const agenda = whose(raw, state);
  if (!agenda || enabled === null || (weekday === null) === (date === null)) return null;
  if (date !== null && date < state.today) return null;
  return { kind: 'on_request', weekday, date, enabled, ...agenda };
};

const remove: Build = ({ remove: what, target }, { state }) =>
  what && target && exists(what, target, state) ? { kind: 'remove', what, target } : null;

export const ACCOUNT_BUILDERS = {
  setting,
  feature,
  message,
  playbook_add: playbookAdd,
  service_detail: serviceDetail,
  discount_add: discountAdd,
  package_add: packageAdd,
  place_add: placeAdd,
  date_hours: dateHours,
  on_request: onRequest,
  edit,
  who_does: whoDoes,
  remove,
} as const satisfies Partial<Record<Change['kind'], Build>>;
