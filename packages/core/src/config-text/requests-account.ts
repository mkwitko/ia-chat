import { parseBusinessProfile } from '../profile/business-profile.ts';
import { ServiceDetail } from './change-account.ts';
import { isClientChange } from './change-client.ts';
import type { Change } from './change.ts';
import { isVisitChange } from './change-visit.ts';
import { isTalkChange } from './change-talk.ts';
import { talkRequest } from './talk-cards.ts';
import { visitRequest } from './visit-cards.ts';
import { clientRequest } from './client-cards.ts';
import type { AccountChange, AccountKind } from './describe-account.ts';
import { editDef } from './edits.ts';
import { whoDoesRequest } from './who-does.ts';
import { messageRequest } from './message-texts.ts';
import { removeRequest } from './removable.ts';
import type { ApiRequest } from './requests.ts';
import { profileRequest } from './profile-setting.ts';
import { put, Switch } from './setting-kinds.ts';
import { settingOf } from './settings.ts';
import { agendaOf, type AgendaExceptions, type ConfigState } from './state.ts';

// H-277: the changes that make the chat complete, as the requests their screens send.

type Of<K extends Change['kind']> = Extract<Change, { kind: K }>;
const post = (url: string, payload: object): ApiRequest => ({ method: 'POST', url, payload });

function serviceDetail({ serviceId, field, value }: Of<'service_detail'>, state: ConfigState) {
  const found = state.services.find((one) => one.id === serviceId);
  if (!found) return null;
  const { name, durationMinutes, priceCents, visibleToPatient } = found;
  const changed = field === ServiceDetail.visibleToPatient ? value === Switch.on : value || null;
  const payload = { name, durationMinutes, priceCents, visibleToPatient, [field]: changed };
  return put(`/api/services/${serviceId}`, payload);
}

function packageAdd(change: Of<'package_add'>, state: ConfigState): ApiRequest {
  const { name, priceCents, sessions } = change;
  const added = { name, priceCents, sessions };
  const { packages } = parseBusinessProfile(state.profile.businessProfile);
  return profileRequest(state, { packages: [...packages, added] });
}

const EXCEPTIONS = '/api/availability/exceptions';
const NO_EXCEPTIONS: AgendaExceptions = { weekdays: [], dates: [], overrides: [] };
const without = <T>(list: readonly T[], item: T): T[] => list.filter((one) => one !== item);

/** The whole set of exceptions with this date's hours in it: a date is one thing or the other. */
function dateHours({ date, windows, professionalId }: Of<'date_hours'>, state: ConfigState) {
  const now = agendaOf(state, professionalId)?.exceptions ?? NO_EXCEPTIONS;
  const others = now.overrides.filter((one) => one.date !== date);
  return put(EXCEPTIONS, {
    professionalId,
    weekdays: now.weekdays,
    dates: without(now.dates, date),
    overrides: [...others, { date, windows }],
  });
}

function onRequest(change: Of<'on_request'>, state: ConfigState) {
  const { weekday, date, enabled, professionalId } = change;
  const now = agendaOf(state, professionalId)?.exceptions ?? NO_EXCEPTIONS;
  const next = { ...now };
  if (weekday !== null)
    next.weekdays = [...without(now.weekdays, weekday), ...(enabled ? [weekday] : [])];
  if (date !== null) {
    next.dates = [...without(now.dates, date), ...(enabled ? [date] : [])];
    next.overrides = now.overrides.filter((one) => one.date !== date);
  }
  return put(EXCEPTIONS, { professionalId, ...next });
}

const REQUESTS: {
  readonly [K in AccountKind]: (change: Of<K>, state: ConfigState) => ApiRequest | null;
} = {
  setting: ({ key, value }, state) => settingOf(key).request(value, state),
  feature: ({ feature, enabled }) => put('/api/features', { features: { [feature]: enabled } }),
  message: ({ key, text }, state) => messageRequest(key, text, state),
  playbook_add: ({ text }, { playbook }) =>
    put('/api/assistant/playbook', { steps: [...playbook, { text, enabled: true }] }),
  service_detail: serviceDetail,
  discount_add: ({ serviceId, discount: kind, value, condition }) =>
    post('/api/discounts', { serviceId, kind, value, condition, active: true }),
  package_add: packageAdd,
  place_add: ({ name, address }) => post('/api/locations', { name, address }),
  date_hours: dateHours,
  on_request: onRequest,
  edit: ({ field, ...edit }, state) => editDef(field).request(edit, state),
  who_does: whoDoesRequest,
  remove: ({ what, target }, state) => removeRequest(what, target, state),
};

/** Null when the target no longer exists (the account moved since the proposal). */
export function accountRequest(change: AccountChange, state: ConfigState): ApiRequest | null {
  if (isTalkChange(change)) return talkRequest(change);
  if (isVisitChange(change)) return visitRequest(change);
  if (isClientChange(change)) return clientRequest(change, state);
  // The table is typed kind by kind; the lookup cannot be.
  const request = REQUESTS[change.kind] as (
    change: AccountChange,
    state: ConfigState,
  ) => ApiRequest | null;
  return request(change, state);
}
