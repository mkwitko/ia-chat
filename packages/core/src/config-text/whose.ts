import type { Raw } from './model.ts';
import type { ConfigState } from './state.ts';

/**
 * Whose agenda a change is for. With more than one professional the owner must say who: null when
 * the model did not, or named someone who is not on the list.
 */
export function whose(
  raw: Pick<Raw, 'professionalId'>,
  { professionals }: ConfigState,
): { professionalId?: string } | null {
  if (professionals.length <= 1) return {};
  const found = professionals.find((one) => one.id === raw.professionalId);
  return found ? { professionalId: found.id } : null;
}
