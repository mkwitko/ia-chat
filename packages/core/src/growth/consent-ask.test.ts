import { describe, expect, it } from 'vitest';
import { CONSENT_BUTTONS, consentAskText, readConsentAnswer } from './consent-ask.ts';

describe('consent question (H-269)', () => {
  it.each([CONSENT_BUTTONS[0], 'Sim!', 'pode sim', '1'])('"%s" agrees', (text) => {
    expect(readConsentAnswer(text)).toBe(true);
  });

  it.each([CONSENT_BUTTONS[1], 'não', '2'])('"%s" refuses', (text) => {
    expect(readConsentAnswer(text)).toBe(false);
  });

  it.each(['sim, e queria marcar quinta', 'pode ser às 15h', 'obrigado'])(
    '"%s" is an ordinary message',
    (text) => {
      expect(readConsentAnswer(text)).toBeNull();
    },
  );

  it('says how to answer without buttons', () => {
    const input = { contactName: 'Bia Exemplo', businessName: 'Consultório Exemplo' };
    expect(consentAskText({ ...input, buttons: false })).toContain('Responda 1 para sim');
    expect(consentAskText({ ...input, buttons: true })).not.toContain('Responda 1');
  });
});
