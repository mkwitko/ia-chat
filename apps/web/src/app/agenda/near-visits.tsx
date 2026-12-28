import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { SwitchRow } from '../growth/switch-row';
import { feedback } from '../setup/feedback';
import { Path, useAvailability } from './agenda-api';
import { NearVisitsCopy as Copy } from './slot-step-copy';

const NEAR_VISITS_PATH = '/api/agenda/near-visits';
const PUT = 'PUT';

/** H-274: offer the times beside the visits already booked; saves as soon as it changes. */
export function NearVisits() {
  const enabled = useAvailability().data?.offerNearVisits;
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (next: boolean) => api(NEAR_VISITS_PATH, { method: PUT, body: { enabled: next } }),
    onSuccess: () => client.invalidateQueries({ queryKey: [Path.availability] }),
  });
  if (enabled === undefined) return null;
  return (
    <SwitchRow
      id="near-visits"
      label={Copy.label}
      hint={Copy.hint}
      checked={enabled}
      disabled={save.isPending}
      onChange={(next) => {
        save.mutate(next, feedback);
      }}
    />
  );
}
