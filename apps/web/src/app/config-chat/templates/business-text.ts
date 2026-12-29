import { setting } from './setting-fields';
import { FieldKind, type Field, type Template } from './template-types';

// H-291: the free texts about the clinic, one at a time.

const MAX_TEXT = 600;
const MAX_WELCOME = 1_000;
const CLEARS = 'Apague tudo para tirar.';

const TEXTS = [
  { value: 'description', label: 'Sobre o consultório' },
  { value: 'audience', label: 'Quem eu atendo' },
  { value: 'preparation', label: 'O que levar ou vestir' },
  { value: 'welcomeMessage', label: 'Mensagem de boas-vindas' },
];
const WELCOME = 'welcomeMessage';
const textField = (id: string, extra: Partial<Field>): Field => ({
  id,
  label: 'Texto',
  hint: CLEARS,
  kind: FieldKind.long,
  optional: true,
  start: ({ settings }, { which = '' }) => settings[which] ?? '',
  ...extra,
});
export const businessText: Template = {
  id: 'business-text',
  label: 'Mudar um texto sobre o consultório',
  fields: [
    { id: 'which', label: 'Qual texto?', kind: FieldKind.select, choices: () => TEXTS },
    textField('text', {
      max: MAX_TEXT,
      when: (_, { which }) => Boolean(which) && which !== WELCOME,
    }),
    textField('welcome', { max: MAX_WELCOME, when: (_, { which }) => which === WELCOME }),
  ],
  build: ({ which = '', text = '', welcome = '' }) => [
    setting(which, (which === WELCOME ? welcome : text).trim()),
  ],
};
