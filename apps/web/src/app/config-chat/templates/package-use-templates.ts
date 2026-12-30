import { centsToInput } from '@/lib/money';
import { PERSON } from './client-fields';
import { cents, PRICE } from './service-fields';
import { FieldKind, type Template, type Values } from './template-types';
import type { ChatOptions } from './templates-api';

// H-291: a package someone bought, and its sessions.

const MAX_SESSIONS = 100;
const MAX_NAME = 80;
const OTHER = 'other';
const YES = 'yes';
const NO = 'no';
const USED = 'used';
const BACK = 'back';
const PACKAGES_OFF = 'O recurso "Saldo de pacotes" está desligado. Ligue em Assistente.';
const Problem = {
  future: 'A compra não pode ser depois de hoje.',
  noneLeft: 'Essa pessoa não tem pacote com sessão sobrando.',
  noneUsed: 'Essa pessoa não tem sessão usada para devolver.',
} as const;

const packagesOff = ({ packageBalance }: ChatOptions) =>
  packageBalance ? undefined : PACKAGES_OFF;

const offered = ({ packages }: ChatOptions, { package: name }: Values) =>
  packages.find((one) => one.name === name);
const picked = (_: ChatOptions, values: Values) => Boolean(values.package);

const packageSold: Template = {
  id: 'package-sold',
  label: 'Registrar pacote que a pessoa comprou',
  empty: packagesOff,
  fields: [
    { ...PERSON, label: 'Quem comprou?' },
    {
      id: 'package',
      label: 'Qual pacote?',
      kind: FieldKind.select,
      choices: ({ packages }) => [
        ...packages.map(({ name }) => ({ value: name, label: name })),
        { value: OTHER, label: 'Outro' },
      ],
    },
    {
      id: 'name',
      label: 'Nome do pacote',
      kind: FieldKind.text,
      max: MAX_NAME,
      when: (_, values) => values.package === OTHER,
    },
    {
      id: 'sessions',
      label: 'Quantas sessões?',
      kind: FieldKind.number,
      max: MAX_SESSIONS,
      when: picked,
      start: (options, values) => String(offered(options, values)?.sessions ?? ''),
    },
    {
      ...PRICE,
      label: 'Valor pago pelo pacote',
      when: picked,
      start: (options, values) => {
        const found = offered(options, values);
        return found ? centsToInput(found.priceCents) : '';
      },
    },
    {
      id: 'day',
      label: 'Comprou em',
      kind: FieldKind.date,
      when: picked,
      start: ({ today }) => today,
    },
    {
      id: 'paid',
      label: 'Já pagou?',
      kind: FieldKind.select,
      when: picked,
      start: () => YES,
      choices: () => [
        { value: YES, label: 'Sim' },
        { value: NO, label: 'Ainda não' },
      ],
    },
  ],
  problem: ({ day = '' }, { today }) => (day > today ? Problem.future : undefined),
  build: (values) => [
    {
      kind: 'client_package',
      contactId: values.person,
      name: values.package === OTHER ? (values.name ?? '').trim() : values.package,
      sessions: Number(values.sessions),
      priceCents: cents(values.price),
      purchasedOn: values.day,
      paid: values.paid === YES,
    },
  ],
};

/** The packages of that person where the session can still be used, or given back. */
const movable = ({ clients }: ChatOptions, { person, way }: Values) =>
  (clients.find((one) => one.id === person)?.packages ?? []).filter(({ used, sessions }) =>
    way === BACK ? used > 0 : used < sessions,
  );

const session: Template = {
  id: 'package-session',
  label: 'Descontar ou devolver uma sessão',
  empty: packagesOff,
  fields: [
    {
      id: 'way',
      label: 'O que fazer?',
      kind: FieldKind.select,
      start: () => USED,
      choices: () => [
        { value: USED, label: 'Descontar uma sessão usada' },
        { value: BACK, label: 'Devolver uma sessão' },
      ],
    },
    { ...PERSON, label: 'De quem?', people: ({ packages }) => packages.length > 0 },
    {
      id: 'package',
      label: 'De qual pacote?',
      kind: FieldKind.select,
      when: (options, values) => movable(options, values).length > 0,
      choices: (options, values) =>
        movable(options, values).map(({ id, name, used, sessions }) => ({
          value: id,
          label: `${name} (${String(used)} de ${String(sessions)} usadas)`,
        })),
    },
  ],
  problem: (values, options) => {
    if (!values.person || movable(options, values).length > 0) return undefined;
    return values.way === BACK ? Problem.noneUsed : Problem.noneLeft;
  },
  build: ({ person, package: packageId, way }) => [
    { kind: 'client_session', contactId: person, packageId, delta: way === BACK ? -1 : 1 },
  ],
};

export const PACKAGE_USE_TEMPLATES: readonly Template[] = [packageSold, session];
