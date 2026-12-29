import { chosen } from './setting-fields';
import { FieldKind, type Field, type Values } from './template-types';
import type { ChatOptions, ClientOption } from './templates-api';

// What the templates about one client share (H-291).

export const PERSON: Field = { id: 'person', label: 'Qual cliente?', kind: FieldKind.person };
export const clientOf = ({ clients }: ChatOptions, { person }: Values): ClientOption | undefined =>
  clients.find((one) => one.id === person);
export const picked = chosen('person');
