import {
  offsetLabel,
  MAX_REMINDERS,
  reminderChoices,
} from '../../account-settings/reminder-presets';
import { MAX_AUTO_TEXT } from '../../growth/auto-message-copy';
import type { ChatOptions, SwitchOption } from './templates-api';
import { FieldKind, type Template, type Values } from './template-types';
import { listOf } from './template-model';

// H-291: Mensagens automáticas.

const SETTING = 'setting';
const ON = 'on';
const OFF = 'off';
const MAX_RETURN_DAYS = 365;
const MAX_REVIEW_HOURS = 48;
const setting = (key: string, value: string) => ({ kind: SETTING, key, value });
const textOf = (options: ChatOptions, { message }: Values) =>
  options.texts.find((one) => one.key === message);

function flipped({ kind, key, on }: SwitchOption) {
  if (kind !== SETTING) return { kind, feature: key, enabled: !on };
  return setting(key, on ? OFF : ON);
}

const switches: Template = {
  id: 'message-switches',
  label: 'Ver, ligar ou desligar mensagens',
  fields: [
    {
      id: 'on',
      label: 'Deixe marcadas as que devem sair',
      kind: FieldKind.checks,
      optional: true,
      start: (options) =>
        options.switches
          .filter((one) => one.on)
          .map((one) => one.key)
          .join(','),
      choices: (options) =>
        options.switches.map(({ key, title }) => ({ value: key, label: title })),
    },
  ],
  build: (values, options) => {
    const on = listOf(values.on);
    return options.switches.filter((one) => one.on !== on.includes(one.key)).map(flipped);
  },
};

const text: Template = {
  id: 'message-text',
  label: 'Mudar o texto de uma mensagem',
  fields: [
    {
      id: 'message',
      label: 'Qual mensagem?',
      kind: FieldKind.select,
      choices: (options) => options.texts.map(({ key, title }) => ({ value: key, label: title })),
    },
    {
      id: 'text',
      label: 'Texto',
      kind: FieldKind.long,
      hint: 'Apague tudo para voltar ao texto padrão.',
      optional: true,
      max: MAX_AUTO_TEXT,
      when: (_, { message }) => Boolean(message),
      start: (options, values) => textOf(options, values)?.text ?? '',
      names: (options, values) => textOf(options, values)?.placeholders ?? [],
    },
  ],
  build: ({ message, text: said = '' }) => [{ kind: 'message', key: message, text: said.trim() }],
};

const reminders: Template = {
  id: 'reminder-times',
  label: 'Quando mandar os lembretes',
  fields: [
    {
      id: 'times',
      label: 'Quanto tempo antes do horário?',
      kind: FieldKind.checks,
      optional: true,
      max: MAX_REMINDERS,
      start: ({ settings }) => settings.reminders,
      choices: ({ settings }) =>
        reminderChoices(listOf(settings.reminders).map(Number)).map(({ minutes }) => ({
          value: String(minutes),
          label: offsetLabel(minutes),
        })),
    },
  ],
  build: ({ times = '' }) => [setting('reminders', times)],
};

const timing = (input: {
  key: 'returnAfterDays' | 'reviewDelayHours';
  label: string;
  ask: string;
  max: number;
}): Template => ({
  id: input.key,
  label: input.label,
  fields: [
    {
      id: 'amount',
      label: input.ask,
      kind: FieldKind.number,
      max: input.max,
      start: ({ settings }) => settings[input.key],
    },
  ],
  build: ({ amount = '' }) => [setting(input.key, String(Number(amount)))],
});

export const MESSAGE_TEMPLATES: readonly Template[] = [
  switches,
  text,
  reminders,
  timing({
    key: 'returnAfterDays',
    label: 'Quando chamar a pessoa para voltar',
    ask: 'Quantos dias depois do último atendimento?',
    max: MAX_RETURN_DAYS,
  }),
  timing({
    key: 'reviewDelayHours',
    label: 'Quando pedir avaliação',
    ask: 'Quantas horas depois do atendimento?',
    max: MAX_REVIEW_HOURS,
  }),
];
