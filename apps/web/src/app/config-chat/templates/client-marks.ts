import { clientOf, PERSON, picked } from './client-fields';
import { FieldKind, type Template } from './template-types';

// H-291: labels, how the client arrived, who gave up and who wants no automatic message.

const MAX_TAG = 30;
const ADD = 'add';
const REMOVE = 'remove';
const FOLLOWING = 'following';
const ON = 'on';
const TAGS_OFF =
  'O recurso "Etiquetas e anotações nos clientes" está desligado. Ligue em Assistente.';
const NO_TAG = 'Essa pessoa não tem etiqueta.';

const tags: Template = {
  id: 'client-tag',
  label: 'Colocar ou tirar uma etiqueta',
  empty: ({ crm }) => (crm ? undefined : TAGS_OFF),
  fields: [
    {
      id: 'way',
      label: 'O que fazer?',
      kind: FieldKind.select,
      start: () => ADD,
      choices: () => [
        { value: ADD, label: 'Colocar etiqueta' },
        { value: REMOVE, label: 'Tirar etiqueta' },
      ],
    },
    PERSON,
    {
      id: 'tag',
      label: 'Etiqueta',
      kind: FieldKind.text,
      max: MAX_TAG,
      when: (_, { way }) => way === ADD,
    },
    {
      id: 'old',
      label: 'Qual etiqueta?',
      kind: FieldKind.select,
      when: (options, values) =>
        values.way === REMOVE && (clientOf(options, values)?.tags.length ?? 0) > 0,
      choices: (options, values) =>
        (clientOf(options, values)?.tags ?? []).map((tag) => ({ value: tag, label: tag })),
    },
  ],
  problem: (values, options) =>
    values.way === REMOVE && clientOf(options, values)?.tags.length === 0 ? NO_TAG : undefined,
  build: ({ person, way, tag = '', old }) => [
    way === ADD
      ? { kind: 'client_edit', contactId: person, field: 'tagAdd', value: tag.trim() }
      : { kind: 'client_edit', contactId: person, field: 'tagRemove', value: old },
  ],
};

const situation: Template = {
  id: 'client-lost',
  label: 'Marcar que a pessoa desistiu',
  fields: [
    PERSON,
    {
      id: 'lost',
      label: 'Por quê?',
      kind: FieldKind.select,
      when: picked,
      start: (options, values) => clientOf(options, values)?.lostReason ?? '',
      choices: ({ choices }) => [
        ...(choices.lost ?? []),
        { value: FOLLOWING, label: 'Não desistiu: tirar a marca' },
      ],
    },
  ],
  build: ({ person, lost }) => [
    {
      kind: 'client_edit',
      contactId: person,
      field: 'lost',
      value: lost === FOLLOWING ? '' : lost,
    },
  ],
};

const origin: Template = {
  id: 'client-origin',
  label: 'Dizer como a pessoa chegou',
  fields: [
    PERSON,
    {
      id: 'origin',
      label: 'Como chegou?',
      kind: FieldKind.select,
      when: picked,
      start: (options, values) => {
        const now = clientOf(options, values)?.origin ?? '';
        return options.choices.origin?.some((one) => one.value === now) ? now : '';
      },
      choices: ({ choices }) => choices.origin ?? [],
    },
  ],
  build: ({ person, origin: value }) => [
    { kind: 'client_edit', contactId: person, field: 'origin', value },
  ],
};

const stop: Template = {
  id: 'client-opt-out',
  label: 'Parar mensagens automáticas para alguém',
  fields: [{ ...PERSON, label: 'Para quem?', people: (client) => !client.optedOut }],
  build: ({ person }) => [{ kind: 'client_edit', contactId: person, field: 'optOut', value: ON }],
};

export const CLIENT_MARKS: readonly Template[] = [tags, situation, origin, stop];
