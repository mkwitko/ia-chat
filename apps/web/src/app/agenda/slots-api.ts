import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Path, type Slot } from './agenda-api';

export interface SlotsOf {
  day: string;
  serviceId: string;
  /** H-292: the visit being moved; its own time does not block the others. */
  moving?: string | undefined;
}

/** One day's free slots; shared by the slot list and the day strip's counts (same cache key). */
export const slotsQuery = ({ day, serviceId, moving }: SlotsOf) => ({
  queryKey: [Path.agenda, 'slots', day, serviceId, moving],
  queryFn: () => {
    const params = new URLSearchParams({ day, serviceId, ...(moving ? { moving } : {}) });
    return api<{ slots: Slot[] }>(`${Path.slots}?${params}`);
  },
  enabled: Boolean(day && serviceId),
});

export const useSlots = (of: SlotsOf) => useQuery(slotsQuery(of));
