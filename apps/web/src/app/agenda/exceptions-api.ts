import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Exceptions } from './exceptions-model';

// Mirrors apps/api/src/agenda/exception-routes.ts.

const PATH = '/api/availability/exceptions';
const AVAILABILITY_PATH = '/api/availability';
const AGENDA_PATH = '/api/agenda';

const ofProfessional = (professionalId?: string) =>
  professionalId ? `${PATH}?professionalId=${professionalId}` : PATH;

export const useExceptions = (professionalId?: string) =>
  useQuery({
    queryKey: [PATH, professionalId],
    queryFn: () => api<Exceptions>(ofProfessional(professionalId)),
  });

export const useSaveExceptions = (professionalId?: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (set: Exceptions) =>
      api(PATH, { method: 'PUT', body: { ...set, ...(professionalId ? { professionalId } : {}) } }),
    onSuccess: () =>
      Promise.all(
        [PATH, AVAILABILITY_PATH, AGENDA_PATH].map((base) =>
          client.invalidateQueries({ queryKey: [base] }),
        ),
      ),
  });
};
