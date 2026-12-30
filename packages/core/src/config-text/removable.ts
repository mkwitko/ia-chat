import { parseBusinessProfile } from '../profile/business-profile.ts';
import { Removable } from './change-account.ts';
import { formatReais } from './money.ts';
import type { ApiRequest } from './requests.ts';
import { profileRequest } from './profile-setting.ts';
import { put } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';
import { DiscountKind, type DiscountRule } from '../discounts.ts';

// H-277: taking something away from the chat, through the same routes as the screens' "Remover".

interface Entry {
  target: string;
  /** What the owner reads. */
  text: string;
}

export function discountText(rule: Omit<DiscountRule, 'id' | 'active'>, state: ConfigState) {
  const amount =
    rule.kind === DiscountKind.percent ? `${String(rule.value)}%` : formatReais(rule.value);
  const service = state.services.find((one) => one.id === rule.serviceId)?.name;
  const scope = service ? `em ${service}` : 'em todos os serviços';
  const condition = rule.condition ? ` (${rule.condition})` : '';
  return `${amount} ${scope}${condition}`;
}

const packagesOf = (state: ConfigState) =>
  parseBusinessProfile(state.profile.businessProfile).packages;

const ENTRIES: Readonly<Record<Removable, (state: ConfigState) => Entry[]>> = {
  service: (state) => state.services.map((one) => ({ target: one.id, text: one.name })),
  faq: (state) => state.knowledge.map((one) => ({ target: one.id, text: one.question })),
  time_off: (state) => state.timeOffs.map((one) => ({ target: one.id, text: one.text })),
  discount: (state) =>
    state.discounts.map((one) => ({ target: one.id, text: discountText(one, state) })),
  place: (state) => state.places.map((one) => ({ target: one.id, text: one.name })),
  package: (state) => packagesOf(state).map((one) => ({ target: one.name, text: one.name })),
  playbook_step: (state) => state.playbook.map(({ text }) => ({ target: text, text })),
  never_word: (state) =>
    state.tone.answers.neverWords.map((word) => ({ target: word, text: word })),
  tone_example: ({ tone }) => tone.examples.map((text) => ({ target: text, text })),
  tone_expression: ({ tone }) => tone.answers.expressions.map((text) => ({ target: text, text })),
  date_hours: (state) =>
    (state.professionals[0]?.exceptions.overrides ?? []).map(({ date }) => ({
      target: date,
      text: date.split('-').toReversed().join('/'),
    })),
  unanswered: (state) => state.unanswered.map((one) => ({ target: one.id, text: one.question })),
};

export const entryOf = (what: Removable, target: string, state: ConfigState): Entry | undefined =>
  ENTRIES[what](state).find((one) => one.target === target);
export const exists = (what: Removable, target: string, state: ConfigState): boolean =>
  entryOf(what, target, state) !== undefined;

const byId = (path: string) => (target: string) =>
  ({ method: 'DELETE', url: `${path}/${target}` }) as const;

const REQUESTS: Readonly<Record<Removable, (target: string, state: ConfigState) => ApiRequest>> = {
  service: byId('/api/services'),
  faq: byId('/api/knowledge'),
  time_off: byId('/api/time-offs'),
  discount: byId('/api/discounts'),
  place: byId('/api/locations'),
  package: (target, state) =>
    profileRequest(state, { packages: packagesOf(state).filter((one) => one.name !== target) }),
  playbook_step: (target, state) =>
    put('/api/assistant/playbook', { steps: state.playbook.filter((one) => one.text !== target) }),
  never_word: (target, { tone }) => {
    const neverWords = tone.answers.neverWords.filter((word) => word !== target);
    return put('/api/tone', { ...tone, answers: { ...tone.answers, neverWords } });
  },
  tone_example: (target, { tone }) =>
    put('/api/tone', { ...tone, examples: tone.examples.filter((one) => one !== target) }),
  tone_expression: (target, { tone }) => {
    const expressions = tone.answers.expressions.filter((one) => one !== target);
    return put('/api/tone', { ...tone, answers: { ...tone.answers, expressions } });
  },
  date_hours: (target, { professionals }) => {
    const { weekdays = [], dates = [], overrides = [] } = professionals[0]?.exceptions ?? {};
    const kept = overrides.filter((one) => one.date !== target);
    return put('/api/availability/exceptions', { weekdays, dates, overrides: kept });
  },
  unanswered: (target, { unanswered }) => ({
    method: 'POST',
    url: '/api/knowledge/unanswered/dismiss',
    payload: { ids: unanswered.find((one) => one.id === target)?.ids ?? [target] },
  }),
};

export const removeRequest = (what: Removable, target: string, state: ConfigState) =>
  exists(what, target, state) ? REQUESTS[what](target, state) : null;
