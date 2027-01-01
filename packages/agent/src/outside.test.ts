import { OutsideAnswer, parseBusinessProfile } from '@app/core';
import { describe, expect, it } from 'vitest';
import { outsideLines } from './outside.ts';

const lines = (own: object) => outsideLines(parseBusinessProfile(own)).join('\n');

describe('what is not about the clinic (H-312)', () => {
  it('no choice, or the default chosen: nothing is added to the prompt', () => {
    expect(lines({})).toBe('');
    const { pass, decline } = OutsideAnswer;
    expect(lines({ personalMatters: pass, salesOffers: decline })).toBe('');
  });

  it('each choice and the own words reach the prompt', () => {
    expect(lines({ salesOffers: OutsideAnswer.pass })).toContain('transferir_para_humano');
    expect(lines({ personalMatters: OutsideAnswer.decline })).toContain('não transfira');
    expect(lines({ outsideText: 'Diga que respondo à noite.' })).toContain('respondo à noite');
  });
});
