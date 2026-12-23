import { describe, expect, it } from 'vitest';
import { syncMessage, SyncStatus } from './google-sync-model';

const done = (updated: number, open: number) =>
  syncMessage({ status: SyncStatus.done, updated, open });

describe('syncMessage (H-237)', () => {
  it('says what changed, and first what still differs', () => {
    expect(done(0, 0)).toBe('Agenda atualizada.');
    expect(done(1, 0)).toContain('1 atendimento acertado');
    expect(done(2, 1)).toContain('1 atendimento ainda está diferente');
  });

  it('does not say it is updated while the check still runs', () => {
    expect(syncMessage({ status: SyncStatus.pending })).not.toContain('atualizada');
  });
});
