import { describe, expect, it } from 'vitest';
import { oncePerTurn } from './book-once.ts';

const BOOKED = { agendamento: { id: 'a1' } };
const REFUSED = { erro: 'horario_indisponivel' };

describe('oncePerTurn (H-119, lab mensagens-picadas)', () => {
  it('runs the booking once; a repeat gets the first result back, not a refusal', async () => {
    const context = { effects: { handoff: false } };
    let calls = 0;
    const run = () => {
      calls += 1;
      return Promise.resolve(BOOKED);
    };
    expect(await oncePerTurn(context, run)).toEqual(BOOKED);
    const again = await oncePerTurn(context, run);
    expect(calls).toBe(1);
    expect(again).toMatchObject(BOOKED);
    expect(again).not.toHaveProperty('erro');
  });

  it('lets the model retry after a refusal', async () => {
    const context = { effects: { handoff: false } };
    expect(await oncePerTurn(context, () => Promise.resolve(REFUSED))).toEqual(REFUSED);
    expect(await oncePerTurn(context, () => Promise.resolve(BOOKED))).toEqual(BOOKED);
  });
});
