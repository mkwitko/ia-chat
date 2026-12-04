import { describe, expect, it } from 'vitest';
import { offeredTimes } from './checked.ts';

describe('offeredTimes (times the assistant already offered pass the time check)', () => {
  it('takes times from earlier assistant replies only, never from the patient', () => {
    const history = [
      { role: 'user' as const, content: 'pode ser dia 8 às 14h?' },
      { role: 'assistant' as const, content: 'Tenho terça, 08/12, às 8h ou 12h.' },
    ];
    expect(offeredTimes({ history })).toEqual(['08:00', '12:00']);
  });
});
