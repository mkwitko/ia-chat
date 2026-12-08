import { describe, expect, it } from 'vitest';
import { AmountKind, PrepaymentMode, type DepositSettingsView } from './deposits-api';
import { initialForm, maskPercent, toBody, withKind } from './prepayment-model';

const view: DepositSettingsView = {
  settings: null,
  services: [
    { id: 's1', name: 'Sessão', priceCents: 18_000, depositCents: 5_000, depositPercent: null },
  ],
  feature: undefined,
  availableMethods: ['pix'],
};

describe('prepayment form (H-85)', () => {
  it('sends a fixed default and per-service amounts in cents', () => {
    const form = { ...initialForm(view), amount: 'R$ 40,50' };
    expect(toBody(form)).toMatchObject({
      mode: PrepaymentMode.deposit,
      fixedCents: 4_050,
      percent: null,
      services: [{ id: 's1', depositCents: 5_000, depositPercent: null }],
    });
  });

  it('sends percents when the kind is percent, clearing the reais typed before', () => {
    const form = { ...withKind(initialForm(view), AmountKind.percent), amount: '30' };
    expect(toBody(form)).toMatchObject({
      fixedCents: null,
      percent: 30,
      services: [{ id: 's1', depositCents: null, depositPercent: null }],
    });
  });

  it('refuses a value that is not money or a percent', () => {
    expect(toBody({ ...initialForm(view), amount: 'abc' })).toBe('invalidAmount');
    const percent = withKind(initialForm(view), AmountKind.percent);
    expect(toBody({ ...percent, amount: '0' })).toBe('invalidPercent');
  });

  it('masks a percent to digits up to 100', () => {
    expect(maskPercent('25%')).toBe('25');
    expect(maskPercent('250')).toBe('100');
    expect(maskPercent('x')).toBe('');
  });
});
