import { receiptOf, toToolOutput } from '@app/agent';
import { AgendaError } from '@app/db';
import { describe, expect, it } from 'vitest';
import { DEPOSIT_NOT_CONFIRMED } from './appointment-tools.ts';

// H-122 (review item 4): confirmar_presenca refused by the database while the Pix is pending.

describe('confirmar_presenca with the deposit pending', () => {
  it('says nothing was confirmed, in words the model can pass on', () => {
    const context = { effects: { handoff: false }, timezone: 'America/Sao_Paulo' };
    const receipt = receiptOf(
      { ok: false, error: AgendaError.depositPending },
      { reread: null, replay: false },
    );
    const out = toToolOutput(receipt, context);
    expect(out).toEqual(DEPOSIT_NOT_CONFIRMED);
    expect(out).toMatchObject({ erro: 'sinal_pendente' });
    expect(context.effects.handoff).toBe(false);
  });
});
