import { describe, expect, it } from 'vitest';
import { slotChoiceState } from './slot-choice.ts';

describe('slotChoiceState (H-297)', () => {
  const said = {
    offer: 'Tenho 9h ou 9h30.',
    answer: 'o mais tarde',
    timezone: 'America/Sao_Paulo',
  };

  it('writes the slot in the clinic time zone, as measured in the lab', () => {
    const at = (iso: string) => slotChoiceState({ ...said, startsAt: new Date(iso) }).horario;
    expect(at('2027-01-12T20:00:00Z')).toBe('terça-feira, 12/01, às 17h');
    expect(at('2027-01-12T12:30:00Z')).toBe('terça-feira, 12/01, às 09h30');
  });
});
