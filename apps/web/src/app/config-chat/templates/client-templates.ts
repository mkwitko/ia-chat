import type { ClientOption } from './templates-api';
import { CLIENT_MARKS } from './client-marks';
import { clientOf, PERSON, picked } from './client-fields';
import { listOf } from './template-model';
import { FieldKind, type Template, type TypedChange, type Values } from './template-types';
import { WEEKDAYS } from './weekdays';

// H-291: Clientes. Each answer is one change of that person's file.

const MAX_CLIENTS = 30;
const MAX_NAME = 120;
const MAX_EMAIL = 254;
const MAX_CALL_NAME = 40;
const ANY = 'any';

/** What each field of the file holds now, as the change carries it. */
type Now = Readonly<Record<string, string>>;
function edits(values: Values, now: Now): TypedChange[] {
  return Object.entries(now).flatMap(([field, before]) => {
    const value = (values[field] ?? '').trim();
    const said = value === ANY ? '' : value;
    if (said === before) return [];
    return [{ kind: 'client_edit', contactId: values.person, field, value: said }];
  });
}

const returning: Template = {
  id: 'client-returning',
  label: 'Dizer quem já é meu cliente',
  fields: [
    {
      ...PERSON,
      label: 'Quem já é seu cliente?',
      max: MAX_CLIENTS,
      people: (client) => !client.returning,
    },
  ],
  build: ({ person }) =>
    listOf(person).map((contactId) => ({ kind: 'client_mark', contactId, returning: true })),
};

const contactNow = (client: ClientOption | undefined): Now => ({
  name: client?.name ?? '',
  email: client?.email ?? '',
});
const contact: Template = {
  id: 'client-contact',
  label: 'Corrigir nome ou e-mail',
  fields: [
    PERSON,
    {
      id: 'name',
      label: 'Nome',
      kind: FieldKind.text,
      max: MAX_NAME,
      when: picked,
      start: (options, values) => contactNow(clientOf(options, values)).name ?? '',
    },
    {
      id: 'email',
      label: 'E-mail (opcional)',
      kind: FieldKind.text,
      max: MAX_EMAIL,
      optional: true,
      when: picked,
      start: (options, values) => contactNow(clientOf(options, values)).email ?? '',
    },
  ],
  build: (values, options) => edits(values, contactNow(clientOf(options, values))),
};

const likesNow = (client: ClientOption | undefined): Now => ({
  callName: client?.callName ?? '',
  period: client?.preferredPeriod ?? '',
  weekdays: WEEKDAYS.map(({ value }) => value)
    .filter((day) => client?.preferredWeekdays.includes(Number(day)))
    .join(','),
});
const likes: Template = {
  id: 'client-preferences',
  label: 'Anotar o que a pessoa prefere',
  fields: [
    PERSON,
    {
      id: 'callName',
      label: 'Como chamar (opcional)',
      kind: FieldKind.text,
      max: MAX_CALL_NAME,
      optional: true,
      when: picked,
      start: (options, values) => likesNow(clientOf(options, values)).callName ?? '',
    },
    {
      id: 'period',
      label: 'Período preferido',
      kind: FieldKind.select,
      when: picked,
      start: (options, values) => clientOf(options, values)?.preferredPeriod ?? ANY,
      choices: () => [
        { value: ANY, label: 'Sem preferência' },
        { value: 'morning', label: 'Manhã' },
        { value: 'afternoon', label: 'Tarde' },
        { value: 'evening', label: 'Noite' },
      ],
    },
    {
      id: 'weekdays',
      label: 'Dias preferidos (opcional)',
      kind: FieldKind.checks,
      optional: true,
      when: picked,
      start: (options, values) => likesNow(clientOf(options, values)).weekdays ?? '',
      choices: () => WEEKDAYS,
    },
  ],
  build: (values, options) => edits(values, likesNow(clientOf(options, values))),
};

export const CLIENT_TEMPLATES: readonly Template[] = [returning, likes, contact, ...CLIENT_MARKS];
