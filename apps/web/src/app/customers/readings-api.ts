import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/customers/readings-routes.ts (H-53).

export const IdField = { fullName: 'fullName', cpf: 'cpf', birthDate: 'birthDate' } as const;
export type IdField = (typeof IdField)[keyof typeof IdField];

export type IdFields = Record<IdField, string | null>;

export interface DocumentReading {
  id: string;
  createdAt: string;
  fields: IdFields;
  current: IdFields;
}

export interface ReadingsView {
  documents: DocumentReading[];
}

const path = (customerId: string) => `/api/customers/${customerId}/readings`;
const POST = 'POST';

export const useReadings = (customerId: string) =>
  useQuery({
    queryKey: [path(customerId)],
    queryFn: () => api<ReadingsView>(path(customerId)),
  });

export function useDecideReading(customerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: IdField[] }) =>
      api<ReadingsView>(`${path(customerId)}/${id}`, { method: POST, body: { accept } }),
    onSuccess: async (data) => {
      client.setQueryData([path(customerId)], (old: ReadingsView | undefined) => ({
        ...old,
        ...data,
      }));
      await client.invalidateQueries({ queryKey: [`/api/customers/${customerId}`] });
    },
  });
}
