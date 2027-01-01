import { HandoffReason } from '@app/db';
import { describe, expect, it } from 'vitest';
import { handoffOf } from './fixed-reply.ts';

// H-307: lab, 31/12/2026: the answer sent the person to the SAMU and the professional was not told.
describe('handoffOf after a health handoff was sent back', () => {
  const sentBack = { handoff: false, healthRechecked: true };

  it('hands off when the answer is an emergency one', () => {
    expect(handoffOf(sentBack, 'Ligue agora para o SAMU no 192.')).toEqual({
      handoff: true,
      handoffReason: HandoffReason.urgency,
    });
  });

  it('keeps the conversation when the answer offers times', () => {
    expect(handoffOf(sentBack, 'Tenho hoje às 17h.').handoff).toBe(false);
  });
});
