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

  // H-121: approve mode; a refused reply's retry drops its proposal (respond.ts onAttempt).
  it('a proposal dropped by the retry is proposed again, so the draft carries it', async () => {
    const proposal = {
      action: 'agendar',
      serviceId: 's1',
      startsAt: '2027-01-07T12:00:00.000Z',
      service: 'Avaliação',
      when: 'quinta 9h',
    } as const;
    const context: Parameters<typeof oncePerTurn>[0] = { effects: { handoff: false } };
    const propose = () => {
      context.effects.proposal = proposal;
      return Promise.resolve({ proposta: 'agendar quinta 9h' });
    };
    await oncePerTurn(context, propose);
    delete context.effects.proposal;
    await oncePerTurn(context, propose);
    expect(context.effects.proposal).toEqual(proposal);
  });

  // H-122 (review item 16): two agendar calls in the same step, 10:00 and 11:00, both read an
  // empty slot before either finished; the per-time key let both book.
  it('two parallel calls book once', async () => {
    const context: Parameters<typeof oncePerTurn>[0] = { effects: { handoff: false } };
    const booked: string[] = [];
    const book = (time: string) => async () => {
      await Promise.resolve();
      booked.push(time);
      return { agendamento: { inicio: time } };
    };
    const [first, second] = await Promise.all([
      oncePerTurn(context, book('10:00')),
      oncePerTurn(context, book('11:00')),
    ]);
    expect(booked).toEqual(['10:00']);
    expect(first).toEqual({ agendamento: { inicio: '10:00' } });
    expect(second).toMatchObject({ agendamento: { inicio: '10:00' } });
  });
});
