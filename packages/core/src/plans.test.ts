import { describe, expect, it } from 'vitest';
import {
  PlanId,
  SETUP_FEE,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  canAddProfessional,
  extraProfessionals,
  firstChargeCents,
  subscriptionCents,
  usageStatus,
} from './plans.ts';

const at = (conversations: number, capCents: number | null = null) =>
  usageStatus({ plan: PlanId.essencial, conversations, capCents });

describe('usageStatus (franchise 300, R$ 0,40 per extra conversation)', () => {
  it('warns at 80% and fills at 100%', () => {
    expect(at(239)).toMatchObject({ warning: false, full: false });
    expect(at(240)).toMatchObject({ warning: true, full: false, percent: 80 });
    expect(at(300)).toMatchObject({ full: true, overageCents: 0, restricted: false });
  });

  it('counts overage and never restricts without a cap', () => {
    expect(at(350)).toMatchObject({ overageConversations: 50, overageCents: 2000, percent: 116 });
    expect(at(100_000).restricted).toBe(false);
  });

  it('restricts only when the overage passes the cap', () => {
    expect(at(350, 2000).restricted).toBe(false);
    expect(at(351, 2000).restricted).toBe(true);
    expect(at(300, 0).restricted).toBe(false);
    expect(at(301, 0).restricted).toBe(true);
  });
});

describe('professionals per plan (founder/pricing.md)', () => {
  it('Essencial, Agenda and Pro have one professional', () => {
    for (const plan of [PlanId.essencial, PlanId.agenda, PlanId.pro]) {
      expect(canAddProfessional(plan, 0)).toBe(true);
      expect(canAddProfessional(plan, 1)).toBe(false);
    }
  });

  it('Clínica includes two and adds paid extras beyond them', () => {
    expect(canAddProfessional(PlanId.clinica, 5)).toBe(true);
    expect(extraProfessionals(PlanId.clinica, 2)).toBe(0);
    expect(extraProfessionals(PlanId.clinica, 4)).toBe(2);
    expect(extraProfessionals(PlanId.agenda, 1)).toBe(0);
  });

  it('the subscription adds R$ 147 per Clínica extra; other plans never add', () => {
    expect(subscriptionCents(PlanId.clinica, 1)).toBe(69_700);
    expect(subscriptionCents(PlanId.clinica, 2)).toBe(69_700);
    expect(subscriptionCents(PlanId.clinica, 3)).toBe(84_400);
    expect(subscriptionCents(PlanId.clinica, 5)).toBe(113_800);
    expect(subscriptionCents(PlanId.pro, 1)).toBe(49_700);
  });

  it('the first charge carries the extras of the first month', () => {
    expect(firstChargeCents(PlanId.clinica, 3)).toBe(24_850 + 84_400);
  });

  it('each Clínica extra adds 250 conversations to the franchise', () => {
    const usage = (professionals: number) =>
      usageStatus({ plan: PlanId.clinica, conversations: 1_250, capCents: null, professionals });
    expect(usage(2)).toMatchObject({ franchise: 1_000, overageConversations: 250 });
    expect(usage(3)).toMatchObject({ franchise: 1_250, overageConversations: 0, full: true });
    expect(
      usageStatus({ plan: PlanId.pro, conversations: 0, capCents: null, professionals: 3 })
        .franchise,
    ).toBe(1_000);
  });
});

describe('setup fee (owner decision, 30/11/2026)', () => {
  it('is R$ 497,00 in two R$ 248,50 installments, the first with the first month', () => {
    expect(SETUP_FEE).toBe(49_700);
    expect(SETUP_FEE_INSTALLMENT * SETUP_FEE_INSTALLMENTS).toBe(SETUP_FEE);
    expect(SETUP_FEE_INSTALLMENT).toBe(24_850);
    expect(firstChargeCents(PlanId.essencial)).toBe(44_550);
    expect(firstChargeCents(PlanId.agenda)).toBe(54_550);
  });
});
