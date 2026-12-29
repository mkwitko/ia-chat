import { chosen } from './setting-fields';
import { FieldKind, type Field, type Template, type Values } from './template-types';
import type { ChatOptions } from './templates-api';

// H-291: where the clients go.

const MAX_ADDRESS = 300;
const MAX_ARRIVAL = 1_000;
const MAX_NAME = 80;
const NO_PLACE = 'Você ainda não tem endereço. Use "Cadastrar um endereço".';

const placeOf = ({ places }: ChatOptions, { place }: Values) =>
  places.find((one) => one.id === place);
const PLACE: Field = {
  id: 'place',
  label: 'Qual endereço?',
  kind: FieldKind.select,
  choices: ({ places }) => places.map(({ id, name }) => ({ value: id, label: name })),
};
const ADDRESS: Field = {
  id: 'address',
  label: 'Endereço completo',
  kind: FieldKind.text,
  max: MAX_ADDRESS,
};

const address: Template = {
  id: 'place-edit',
  label: 'Mudar endereço ou como chegar',
  empty: ({ places }) => (places.length > 0 ? undefined : NO_PLACE),
  fields: [
    PLACE,
    {
      ...ADDRESS,
      when: chosen('place'),
      start: (options, values) => placeOf(options, values)?.address ?? '',
    },
    {
      id: 'arrival',
      label: 'Como chegar (opcional)',
      hint: 'Ex.: portão azul, interfone 12',
      kind: FieldKind.long,
      max: MAX_ARRIVAL,
      optional: true,
      when: chosen('place'),
      start: (options, values) => placeOf(options, values)?.arrival ?? '',
    },
  ],
  build: (values, options) => {
    const now = placeOf(options, values);
    const edit = (field: string, value = '', before = '') =>
      value.trim() === before
        ? []
        : [{ kind: 'edit', field, target: values.place, value: value.trim() }];
    return [
      ...edit('placeAddress', values.address, now?.address),
      ...edit('placeArrival', values.arrival, now?.arrival),
    ];
  },
};
const placeAdd: Template = {
  id: 'place-add',
  label: 'Cadastrar um endereço',
  fields: [
    {
      id: 'name',
      label: 'Nome do lugar',
      hint: 'Ex.: Consultório do centro',
      kind: FieldKind.text,
      max: MAX_NAME,
    },
    ADDRESS,
  ],
  build: ({ name = '', address: full = '' }) => [
    { kind: 'place_add', name: name.trim(), address: full.trim() },
  ],
};

export const PLACE_TEMPLATES: readonly Template[] = [address, placeAdd];
