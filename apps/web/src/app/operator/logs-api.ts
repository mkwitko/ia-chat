import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/operator/logs.ts (H-168).

export const LogSource = { operator: 'operator', event: 'event' } as const;
export type LogSource = (typeof LogSource)[keyof typeof LogSource];

export interface LogEntry {
  id: string;
  at: string;
  source: LogSource;
  /** An operator action (`operator.courtesy`) or a platform event name (`dead_letter`). */
  type: string;
  tenantId: string | null;
  tenantName: string | null;
  actorEmail: string | null;
  details: Record<string, unknown>;
}

export interface LogPage {
  items: LogEntry[];
  page: number;
  hasMore: boolean;
}

export interface LogFilters {
  tenantId: string;
  type: string;
  /** `yyyy-mm-dd` from a date input, local day; empty = open. */
  from: string;
  to: string;
}

export const NO_FILTERS: LogFilters = { tenantId: '', type: '', from: '', to: '' };
const LOGS_PATH = '/api/operator/logs';

/** The query string the API takes: empty filters are left out, days become local-day instants. */
export function logsQuery(filters: LogFilters, page: number): string {
  const params = new URLSearchParams({ page: String(page) });
  if (filters.tenantId) params.set('tenantId', filters.tenantId);
  if (filters.type) params.set('type', filters.type);
  if (filters.from) params.set('from', new Date(`${filters.from}T00:00:00`).toISOString());
  if (filters.to) params.set('to', new Date(`${filters.to}T23:59:59.999`).toISOString());
  return params.toString();
}

export const useLogs = (filters: LogFilters, page: number) =>
  useQuery({
    queryKey: [LOGS_PATH, filters, page],
    queryFn: () => api<LogPage>(`${LOGS_PATH}?${logsQuery(filters, page)}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
