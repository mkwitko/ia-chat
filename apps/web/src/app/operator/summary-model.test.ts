import { describe, expect, it } from 'vitest';
import type { ClientRow } from './operator-api';
import { summarize } from './summary-model';

const row = (extra: Partial<ClientRow>) => extra as ClientRow;

describe('summarize', () => {
  it('totals clients, active, disconnected, human conversations, failures and cost', () => {
    const rows = [
      row({
        status: 'active',
        channelStatus: 'connected',
        humanTotal: 2,
        failedTurns24h: 1,
        costCents: 10,
      }),
      row({
        status: 'setup',
        channelStatus: 'disconnected',
        humanTotal: 3,
        failedTurns24h: 0,
        costCents: 5,
      }),
    ];
    expect(summarize(rows)).toEqual({
      clients: 2,
      active: 1,
      disconnected: 1,
      humanConversations: 5,
      failed24h: 1,
      costCents: 15,
    });
  });
});
