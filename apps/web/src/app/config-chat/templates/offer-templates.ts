import { centsToInput } from '@/lib/money';
import { cents, NAME, OFF, ON, PRICE, serviceChoices } from './service-fields';
import { listOf } from './template-model';
import { FieldKind, type Template } from './template-types';

// H-291: packages and discounts.

const MAX_SESSIONS = 100;
const MAX_PERCENT = 99;
const MAX_CONDITION = 120;
const EVERY = 'every';
const PERCENT = 'percent';
const FIXED = 'fixed';

const packageAdd: Template = {
  id: 'package-add',
  label: 'Criar um pacote',
  fields: [
    NAME,
    { id: 'sessions', label: 'Quantas sessões?', kind: FieldKind.number, max: MAX_SESSIONS },
    { ...PRICE, label: 'Preço do pacote inteiro' },
  ],
  build: ({ name = '', sessions, price }) => [
    {
      kind: 'package_add',
      name: name.trim(),
      sessions: Number(sessions),
      priceCents: cents(price),
    },
  ],
};

const packagePrice: Template = {
  id: 'package-price',
  label: 'Mudar o preço de um pacote',
  empty: ({ packages }) =>
    packages.length > 0 ? undefined : 'Você ainda não tem pacote. Use "Criar um pacote".',
  fields: [
    {
      id: 'package',
      label: 'Qual pacote?',
      kind: FieldKind.select,
      choices: ({ packages }) => packages.map(({ name }) => ({ value: name, label: name })),
    },
    {
      ...PRICE,
      when: (_, values) => Boolean(values.package),
      start: ({ packages }, values) =>
        centsToInput(packages.find((one) => one.name === values.package)?.priceCents ?? 0),
    },
  ],
  build: (values) => [
    {
      kind: 'edit',
      field: 'packagePrice',
      target: values.package,
      value: String(cents(values.price)),
    },
  ],
};

const discountAdd: Template = {
  id: 'discount-add',
  label: 'Criar um desconto',
  fields: [
    {
      id: 'service',
      label: 'Vale para',
      kind: FieldKind.select,
      start: () => EVERY,
      choices: (options) => [
        { value: EVERY, label: 'Todos os serviços' },
        ...serviceChoices(options),
      ],
    },
    {
      id: 'type',
      label: 'Desconto em',
      kind: FieldKind.select,
      start: () => PERCENT,
      choices: () => [
        { value: PERCENT, label: 'Porcentagem' },
        { value: FIXED, label: 'Reais' },
      ],
    },
    {
      id: 'percent',
      label: 'Quantos por cento?',
      kind: FieldKind.number,
      max: MAX_PERCENT,
      when: (_, { type }) => type === PERCENT,
    },
    {
      id: 'amount',
      label: 'Quanto de desconto?',
      kind: FieldKind.money,
      when: (_, { type }) => type === FIXED,
    },
    {
      id: 'condition',
      label: 'Só em alguma condição? (opcional)',
      hint: 'Ex.: pagamento no Pix',
      kind: FieldKind.text,
      max: MAX_CONDITION,
      optional: true,
    },
  ],
  build: ({ service, type, percent, amount, condition = '' }) => [
    {
      kind: 'discount_add',
      serviceId: service === EVERY ? null : service,
      discount: type,
      value: type === PERCENT ? Number(percent) : cents(amount),
      condition: condition.trim() || null,
    },
  ],
};

const discountSwitches: Template = {
  id: 'discount-switches',
  label: 'Pausar ou voltar um desconto',
  empty: ({ discounts }) =>
    discounts.length > 0 ? undefined : 'Você ainda não tem desconto. Use "Criar um desconto".',
  fields: [
    {
      id: 'on',
      label: 'Deixe marcados os que valem',
      kind: FieldKind.checks,
      optional: true,
      choices: ({ discounts }) => discounts.map(({ id, title }) => ({ value: id, label: title })),
      start: ({ discounts }) =>
        discounts
          .filter((one) => one.active)
          .map(({ id }) => id)
          .join(','),
    },
  ],
  build: ({ on }, { discounts }) =>
    discounts
      .filter((one) => one.active !== listOf(on).includes(one.id))
      .map(({ id, active }) => ({
        kind: 'edit',
        field: 'discountActive',
        target: id,
        value: active ? OFF : ON,
      })),
};

export const OFFER_TEMPLATES: readonly Template[] = [
  packageAdd,
  packagePrice,
  discountAdd,
  discountSwitches,
];
