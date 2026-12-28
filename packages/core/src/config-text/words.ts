import type { ConfigState } from './state.ts';
import type { Window } from './windows.ts';

// Words the before/after cards share (pt-BR).

export const WEEKDAYS = [
  'domingo',
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
] as const;
const CLOSED = 'fechado';

export const windowsText = (windows: readonly Window[]): string =>
  windows.length === 0 ? CLOSED : windows.map((one) => `${one.start} às ${one.end}`).join(' e ');
export const dayText = (iso: string): string => iso.split('-').toReversed().join('/');

/** ", de Ana" when the account has more than one professional. */
export function whoseText({ professionals }: ConfigState, id: string | undefined): string {
  const name = professionals.find((one) => one.id === id)?.name;
  return name && professionals.length > 1 ? `, de ${name}` : '';
}
