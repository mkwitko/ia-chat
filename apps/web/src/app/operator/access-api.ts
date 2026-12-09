import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { CLIENTS_PATH, tenantPath, type TenantConversations } from './operator-api';

// RN-35 (H-168): the access to one client's data. Mirrors apps/api/src/operator/grants.ts.

const ACCESS = 'access';
const POST = 'POST';

export interface AccessGrant {
  reason: string;
  grantedAt: string;
  expiresAt: string;
  endedAt: string | null;
  operatorEmail: string | null;
}

export interface AccessState {
  /** The grant that lets this operator read now; null = none (never asked, expired or ended). */
  active: AccessGrant | null;
  /** Newest first. */
  recent: AccessGrant[];
}

export interface GrantRequest {
  tenantId: string;
  reason: string;
  hours: number;
}

const accessKey = (tenantId: string) => [CLIENTS_PATH, tenantId, ACCESS];
const conversationsKey = (tenantId: string) => [CLIENTS_PATH, tenantId, 'conversations'];

export const useAccessState = (tenantId: string) =>
  useQuery({
    queryKey: accessKey(tenantId),
    queryFn: () => api<AccessState>(tenantPath(tenantId, ACCESS)),
    retry: false,
  });

export function useRequestAccess() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, ...body }: GrantRequest) =>
      api(tenantPath(tenantId, ACCESS), { method: POST, body }),
    onSuccess: (_data, { tenantId }) => client.invalidateQueries({ queryKey: accessKey(tenantId) }),
  });
}

/** Ends the active grant now; the data it opened is dropped from the screen at once. */
export function useEndAccess() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (tenantId: string) => api(tenantPath(tenantId, `${ACCESS}/end`), { method: POST }),
    onSuccess: async (_data, tenantId) => {
      client.removeQueries({ queryKey: conversationsKey(tenantId) });
      await client.invalidateQueries({ queryKey: accessKey(tenantId) });
    },
  });
}

/** Only asked under an active grant (the API refuses it otherwise). */
export const useTenantConversations = (tenantId: string, enabled: boolean) =>
  useQuery({
    queryKey: conversationsKey(tenantId),
    queryFn: () => api<TenantConversations>(tenantPath(tenantId, 'conversations')),
    enabled,
    retry: false,
  });
