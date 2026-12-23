import { randomUUID } from 'node:crypto';
import type { PgBoss } from 'pg-boss';
import { describe, expect, it, vi } from 'vitest';
import { calendarAuditNow } from './calendar-audit-now.ts';

const RESULT = { tenants: 1, divergences: 0, repaired: 1, skipped: 0 };
const WAIT_MS = 1_200;

function bossWith(...states: object[]) {
  const send = vi.fn().mockResolvedValue('job-1');
  const findJobs = vi.fn().mockResolvedValue([states.at(-1)]);
  for (const state of states.slice(0, -1)) findJobs.mockResolvedValueOnce([state]);
  return { boss: { send, findJobs } as unknown as PgBoss, send };
}

describe('calendarAuditNow (H-237)', () => {
  it('queues the audit of that tenant and returns its result', async () => {
    const tenantId = randomUUID();
    const { boss, send } = bossWith({ state: 'active' }, { state: 'completed', output: RESULT });
    const result = await calendarAuditNow(boss, WAIT_MS)(tenantId);
    expect(result).toEqual({ divergences: 0, repaired: 1, skipped: 0 });
    expect(send.mock.calls[0]?.[1]).toEqual({ tenantId, data: {} });
  });

  it('gives up waiting, without failing, when the job is still running', async () => {
    const { boss } = bossWith({ state: 'active' });
    expect(await calendarAuditNow(boss, WAIT_MS)(randomUUID())).toBeNull();
  });
});
