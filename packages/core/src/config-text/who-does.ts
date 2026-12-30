import type { Described } from './describe.ts';
import type { ApiRequest } from './requests.ts';
import { put } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';

// H-288: who performs each service. An empty list means every service (H-45), so the last one
// cannot be taken away here: it would turn into "all of them".

interface WhoDoes {
  professionalId: string;
  serviceId: string;
  enabled: boolean;
}

const DOES = 'faz';
const DOES_NOT = 'não faz';

/** The new list, or null when the person or the service is gone or none would be left. */
export function serviceIdsAfter(change: WhoDoes, state: ConfigState): string[] | null {
  const person = state.professionals.find(({ id }) => id === change.professionalId);
  const all = state.services.map(({ id }) => id);
  if (!person || !all.includes(change.serviceId)) return null;
  const now = person.serviceIds.length > 0 ? person.serviceIds : all;
  const others = now.filter((id) => id !== change.serviceId);
  const next = change.enabled ? [...others, change.serviceId] : others;
  if (next.length === 0) return null;
  return next.length === all.length ? [] : next;
}

export function describeWhoDoes(change: WhoDoes, state: ConfigState): Described {
  const person = state.professionals.find(({ id }) => id === change.professionalId);
  const service = state.services.find(({ id }) => id === change.serviceId);
  const { serviceIds = [] } = person ?? {};
  const does = serviceIds.length === 0 || serviceIds.includes(change.serviceId);
  return {
    title: `${person?.name ?? ''}: ${service?.name ?? ''}`,
    before: does ? DOES : DOES_NOT,
    after: change.enabled ? DOES : DOES_NOT,
  };
}

export function whoDoesRequest(change: WhoDoes, state: ConfigState): ApiRequest | null {
  const serviceIds = serviceIdsAfter(change, state);
  return serviceIds && put(`/api/professionals/${change.professionalId}/services`, { serviceIds });
}
