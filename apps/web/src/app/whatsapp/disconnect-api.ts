import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors DELETE /api/whatsapp and /api/whatsapp/qr (apps/api/src/whatsapp/disconnect.ts).

export const Way = { official: 'official', qr: 'qr' } as const;
export type Way = (typeof Way)[keyof typeof Way];

const PATH: Readonly<Record<Way, string>> = {
  [Way.official]: '/api/whatsapp',
  [Way.qr]: '/api/whatsapp/qr',
};
const DELETE = 'DELETE';

/** After it the whatsapp, qr, onboarding and shell status queries refetch: the choice returns. */
export function useDisconnect(way: Way) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(PATH[way], { method: DELETE }),
    onSuccess: () => client.invalidateQueries(),
  });
}
