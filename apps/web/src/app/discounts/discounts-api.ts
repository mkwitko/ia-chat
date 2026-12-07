import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/setup/discounts-routes.ts; the web does not import server code.

export const DiscountKind = { percent: 'percent', fixed: 'fixed' } as const;
export type DiscountKind = (typeof DiscountKind)[keyof typeof DiscountKind];

export interface Discount {
  id: string;
  /** Null = every service. */
  serviceId: string | null;
  kind: DiscountKind;
  /** Whole percent for `percent`, cents for `fixed`. */
  value: number;
  condition: string | null;
  active: boolean;
}
export type DiscountInput = Omit<Discount, 'id'>;

const PATH = '/api/discounts';
const Method = { post: 'POST', put: 'PUT', delete: 'DELETE' } as const;

export const useDiscounts = () =>
  useQuery({
    queryKey: [PATH],
    queryFn: () => api<{ discounts: Discount[] }>(PATH),
  });

function useWrite<T>(call: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => client.invalidateQueries({ queryKey: [PATH] }),
  });
}

export const useCreateDiscount = () =>
  useWrite((body: DiscountInput) => api(PATH, { method: Method.post, body }));
export const useUpdateDiscount = () =>
  useWrite(({ id, body }: { id: string; body: DiscountInput }) =>
    api(`${PATH}/${id}`, { method: Method.put, body }),
  );
export const useRemoveDiscount = () =>
  useWrite((id: string) => api(`${PATH}/${id}`, { method: Method.delete }));
