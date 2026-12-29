import { parseReais } from '@/lib/money';
import { FieldKind, type Field } from './template-types';
import type { ChatOptions } from './templates-api';

// What the templates of services, packages and discounts share (H-291).

export const ON = 'on';
export const OFF = 'off';
const MAX_NAME = 80;
export const cents = (value: string | undefined): number => parseReais(value ?? '') ?? 0;
export const serviceChoices = ({ services }: ChatOptions) =>
  services.map(({ id, name }) => ({ value: id, label: name }));
export const NAME: Field = { id: 'name', label: 'Nome', kind: FieldKind.text, max: MAX_NAME };
export const PRICE: Field = { id: 'price', label: 'Preço', kind: FieldKind.money };
