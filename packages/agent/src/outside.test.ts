import { OutsideAnswer, parseBusinessProfile } from '@app/core';
import { describe, expect, it } from 'vitest';
import { outsideLines } from './outside.ts';

const lines = (own: object) => outsideLines(parseBusinessProfile(own)).join('\n');

describe('what is not about the clinic (H-312)', () => {
  it('no choice reads as the default: personal passed on, sellers declined', () => {
    const { pass, decline } = OutsideAnswer;
    expect(lines({})).toBe(lines({ personalMatters: pass, salesOffers: decline }));
    expect(outsideLines(parseBusinessProfile({}))).toHaveLength(2);
    expect(lines({}).match(/transferir_para_humano/g)).toHaveLength(1);
  });

  it('each choice and the own words reach the prompt', () => {
    expect(lines({ salesOffers: OutsideAnswer.pass }).match(/transferir_/g)).toHaveLength(2);
    expect(lines({ personalMatters: OutsideAnswer.decline })).not.toContain('transferir_');
    expect(lines({ outsideText: 'Diga que respondo à noite.' })).toContain('respondo à noite');
  });
});
