import { DiscountKind, discountValueError, type DiscountRule } from '../discounts.ts';
import { PLAYBOOK_MAX_STEP_CHARS, type PlaybookStep } from '../playbook/playbook.ts';
import { PROFILE_LIMITS, type BusinessPackage } from '../profile/business-profile.ts';
import {
  CENTS_FORMAT,
  clearable,
  editOf,
  money,
  switched,
  switchOf,
  text,
  wholeOf,
  type EditDef,
} from './edit-kinds.ts';
import { formatReais } from './money.ts';
import { numberInText, priceInText } from './numbers.ts';
import { packagesOf, profileRequest } from './profile-setting.ts';
import { discountText } from './removable.ts';
import { put, said, Switch } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';

// H-288: changing one field of something already registered, one entry of data each. The same
// table feeds the prompt, the check, the card and the request, like the settings (settings.ts).

const DISCOUNT_VALUE = 'Valor do desconto';
const MAX_NAME = 80;
const MAX_ADDRESS = 300;
const MAX_ARRIVAL = 1000;
const MAX_CONDITION = 120;
const MAX_PERSON = 120;
const MAX_QUESTION = 300;

/** An amount shows the same whether it was a percentage or a price before. */
const amountNow = ({ kind, value }: DiscountRule): string =>
  kind === DiscountKind.percent ? `${String(value)}%` : formatReais(value);

const ofPackage = editOf<BusinessPackage>({
  list: packagesOf,
  target: ({ name }) => name,
  label: ({ name }) => name,
  save: (item, changed, state) =>
    profileRequest(state, {
      packages: packagesOf(state).map((one) =>
        one.name === item.name ? { ...one, ...changed } : one,
      ),
    }),
});
const ofDiscount = editOf<DiscountRule>({
  list: ({ discounts }) => discounts,
  target: ({ id }) => id,
  label: discountText,
  save: ({ id, ...rule }, changed) => put(`/api/discounts/${id}`, { ...rule, ...changed }),
});
const ofPlace = editOf<ConfigState['places'][number]>({
  list: ({ places }) => places,
  target: ({ id }) => id,
  label: ({ name }) => name,
  save: ({ id, name, address, arrivalInstructions }, changed) =>
    put(`/api/locations/${id}`, { name, address, arrivalInstructions, ...changed }),
});
const ofStep = editOf<PlaybookStep>({
  list: ({ playbook }) => playbook,
  target: (step) => step.text,
  label: () => '',
  save: (item, changed, { playbook }) =>
    put('/api/assistant/playbook', {
      steps: playbook.map((one) => (one.text === item.text ? { ...one, ...changed } : one)),
    }),
});
const ofQuestion = editOf<ConfigState['knowledge'][number]>({
  list: ({ knowledge }) => knowledge,
  target: ({ id }) => id,
  label: () => '',
  save: ({ id, question, answer }, changed) =>
    put(`/api/knowledge/${id}`, { question, answer, ...changed }),
});
const ofPerson = editOf<ConfigState['professionals'][number]>({
  list: ({ professionals }) => professionals,
  target: ({ id }) => id,
  label: ({ name }) => name,
  save: ({ id }, { name }) => put(`/api/professionals/${id}`, { name }),
});

const isDiscount = (kind: DiscountKind, value: string): boolean =>
  discountValueError(kind, wholeOf(value)) === null;

export const EDITS = {
  packageName: ofPackage({
    title: 'Nome do pacote',
    ...text(PROFILE_LIMITS.packageName),
    now: ({ name }) => name,
    change: (name) => ({ name }),
  }),
  packagePrice: ofPackage({
    title: 'Preço do pacote',
    ...money,
    now: ({ priceCents }) => String(priceCents),
    change: (value) => ({ priceCents: Number(value) }),
  }),
  packageSessions: ofPackage({
    title: 'Sessões do pacote',
    format: 'quantas sessões',
    accepts: (value, words) =>
      wholeOf(value) > 0 &&
      wholeOf(value) <= PROFILE_LIMITS.packageSessions &&
      numberInText(wholeOf(value), words),
    now: ({ sessions }) => String(sessions ?? ''),
    change: (value) => ({ sessions: Number(value) }),
  }),
  discountPercent: ofDiscount({
    title: DISCOUNT_VALUE,
    format: 'porcentagem, só o número',
    accepts: (value, words) =>
      isDiscount(DiscountKind.percent, value) && numberInText(wholeOf(value), words),
    now: amountNow,
    show: (value) => (wholeOf(value) ? `${value}%` : value),
    change: (value) => ({ kind: DiscountKind.percent, value: Number(value) }),
  }),
  discountPrice: ofDiscount({
    title: DISCOUNT_VALUE,
    format: CENTS_FORMAT,
    accepts: (value, words) =>
      isDiscount(DiscountKind.fixed, value) && priceInText(wholeOf(value), words),
    now: amountNow,
    show: (value) => (wholeOf(value) ? formatReais(Number(value)) : value),
    change: (value) => ({ kind: DiscountKind.fixed, value: Number(value) }),
  }),
  discountCondition: ofDiscount({
    title: 'Condição do desconto',
    ...clearable(MAX_CONDITION),
    now: ({ condition }) => condition ?? '',
    change: (value) => ({ condition: value || null }),
  }),
  discountActive: ofDiscount({
    title: 'O assistente oferece o desconto',
    ...switched,
    now: ({ active }) => switchOf(active),
    change: (value) => ({ active: value === Switch.on }),
  }),
  placeName: ofPlace({
    title: 'Nome do endereço',
    ...text(MAX_NAME),
    now: ({ name }) => name,
    change: (name) => ({ name }),
  }),
  placeAddress: ofPlace({
    title: 'Endereço',
    ...text(MAX_ADDRESS),
    now: ({ address }) => address ?? '',
    change: (address) => ({ address }),
  }),
  placeArrival: ofPlace({
    title: 'Como chegar',
    ...clearable(MAX_ARRIVAL),
    now: ({ arrivalInstructions }) => arrivalInstructions ?? '',
    change: (value) => ({ arrivalInstructions: value || null }),
  }),
  playbookText: ofStep({
    title: 'Orientação ao assistente',
    ...text(PLAYBOOK_MAX_STEP_CHARS),
    now: (step) => step.text,
    change: (value) => ({ text: value }),
  }),
  playbookActive: ofStep({
    title: 'Seguir a orientação',
    ...switched,
    now: ({ enabled }) => switchOf(enabled),
    change: (value) => ({ enabled: value === Switch.on }),
  }),
  faqQuestion: ofQuestion({
    title: 'Pergunta',
    ...text(MAX_QUESTION),
    now: ({ question }) => question,
    change: (question) => ({ question }),
  }),
  professionalName: ofPerson({
    title: 'Nome de quem atende',
    format: `as palavras dele, até ${String(MAX_PERSON)} letras`,
    accepts: (value, words) => value.length > 0 && value.length <= MAX_PERSON && said(value, words),
    now: ({ name }) => name,
    change: (name) => ({ name }),
  }),
} as const satisfies Record<string, EditDef>;
export type EditKey = keyof typeof EDITS;
export const EDIT_KEYS = Object.keys(EDITS) as EditKey[];
export const editDef = (key: EditKey): EditDef => EDITS[key];
