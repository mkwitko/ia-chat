import { addDaysIso } from '../../agenda/agenda-dates';
import { PERSON } from './client-fields';
import { PACKAGE_USE_TEMPLATES } from './package-use-templates';
import { cents, PRICE } from './service-fields';
import { FieldKind, type Template } from './template-types';

// H-291: Cobranças e pacotes.

const DUE_DAYS = 3;
const MAX_DESCRIPTION = 200;
const NOT_READY =
  'Para cobrar por aqui, sua conta de recebimentos precisa estar aprovada. Veja em Recebimentos.';
const Problem = {
  noValue: 'O valor precisa ser maior que zero.',
  dueGone: 'O vencimento já passou.',
} as const;

const chargeAdd: Template = {
  id: 'charge-add',
  label: 'Cobrar alguém',
  empty: ({ paymentsReady }) => (paymentsReady ? undefined : NOT_READY),
  fields: [
    { ...PERSON, label: 'De quem?' },
    { ...PRICE, label: 'Valor' },
    {
      id: 'description',
      label: 'O que é',
      kind: FieldKind.text,
      max: MAX_DESCRIPTION,
      start: () => 'Atendimento',
    },
    {
      id: 'due',
      label: 'Vencimento',
      kind: FieldKind.date,
      start: ({ today }) => addDaysIso(today, DUE_DAYS),
    },
  ],
  problem: ({ price, due = '' }, { today }) => {
    if (price && cents(price) === 0) return Problem.noValue;
    return due && due < today ? Problem.dueGone : undefined;
  },
  build: ({ person, price, description = '', due }) => [
    {
      kind: 'charge_add',
      contactId: person,
      amountCents: cents(price),
      description: description.trim(),
      dueDate: due,
    },
  ],
};

const chargeCancel: Template = {
  id: 'charge-cancel',
  label: 'Cancelar uma cobrança',
  empty: ({ charges }) => (charges.length > 0 ? undefined : 'Não há cobrança em aberto.'),
  fields: [
    {
      id: 'charge',
      label: 'Qual cobrança?',
      kind: FieldKind.select,
      choices: ({ charges }) => charges.map(({ id, title }) => ({ value: id, label: title })),
    },
  ],
  build: ({ charge }) => [{ kind: 'charge_cancel', chargeId: charge }],
};

export const CHARGE_TEMPLATES: readonly Template[] = [
  chargeAdd,
  chargeCancel,
  ...PACKAGE_USE_TEMPLATES,
];
