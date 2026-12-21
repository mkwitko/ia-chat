import type { ClientRow } from './operator-api';

const ACTIVE = 'active';
const DISCONNECTED = 'disconnected';

export interface Summary {
  clients: number;
  active: number;
  disconnected: number;
  humanConversations: number;
  failed24h: number;
  costCents: number;
}

const sum = (rows: ClientRow[], pick: (row: ClientRow) => number) =>
  rows.reduce((total, row) => total + pick(row), 0);

/** The top line of the operator panel, from the rows already loaded (no extra request). */
export function summarize(rows: ClientRow[]): Summary {
  return {
    clients: rows.length,
    active: rows.filter((r) => r.status === ACTIVE).length,
    disconnected: rows.filter((r) => r.channelStatus === DISCONNECTED).length,
    humanConversations: sum(rows, (r) => r.humanTotal),
    failed24h: sum(rows, (r) => r.failedTurns24h),
    costCents: sum(rows, (r) => r.costCents),
  };
}
