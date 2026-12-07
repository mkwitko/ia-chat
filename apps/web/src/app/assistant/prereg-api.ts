import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// H-110. Mirrors apps/api/src/assistant/preregistration-routes.ts and the PreregField enum.
export const PreregField = {
  fullName: 'full_name',
  birthDate: 'birth_date',
  heardFrom: 'heard_from',
} as const;
export type PreregField = (typeof PreregField)[keyof typeof PreregField];

export interface PreregView {
  fields: PreregField[];
}

const PATH = '/api/assistant/preregistration';
const KEY = [PATH];
const PUT = 'PUT';

export const usePreregistration = () =>
  useQuery({ queryKey: KEY, queryFn: () => api<PreregView>(PATH) });

export function useSavePreregistration() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PreregView) => api<PreregView>(PATH, { method: PUT, body }),
    onSuccess: (data) => {
      client.setQueryData(KEY, data);
    },
  });
}
