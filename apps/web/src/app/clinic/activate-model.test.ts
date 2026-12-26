import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api';
import { activateErrorMessage, activateState } from './activate-model';
import { ActivateCopy as Copy } from './clinic-copy';

const billing = {
  enabled: true,
  subscribed: false,
  complimentary: false,
  setupFeeDue: false,
  setupFeeOpen: false,
  awaitingActivation: true,
  firstMonthCents: 29_820,
  referralPercent: 40,
  trialAvailable: false,
  trialDays: 7,
  trialConversations: 100,
  documentSet: true,
};

describe('activate card (owner, 03/12/2026: the first month is charged on activation)', () => {
  it('lets a courtesy account turn on with no plan and no fee', () => {
    const courtesy = {
      ...billing,
      complimentary: true,
      setupFeeDue: true,
      awaitingActivation: false,
    };
    expect(activateState(true, courtesy)).toEqual({ text: Copy.ready, canTurnOn: true });
  });

  it('waits for the setup, then for the plan and the setup fee', () => {
    expect(activateState(false, billing)).toEqual({ text: Copy.notReady, canTurnOn: false });
    const noPlan = { ...billing, setupFeeDue: true, awaitingActivation: false };
    expect(activateState(true, noPlan)).toEqual({ text: Copy.needsPlan, canTurnOn: false });
    const feeOpen = { ...billing, setupFeeDue: true, setupFeeOpen: true };
    expect(activateState(true, feeOpen)).toEqual({ text: Copy.feeOpen, canTurnOn: false });
  });

  it('the first time it starts the free days, once the CPF/CNPJ is there (H-266)', () => {
    const fresh = {
      ...billing,
      awaitingActivation: false,
      setupFeeDue: true,
      trialAvailable: true,
    };
    expect(activateState(true, fresh)).toEqual({ text: Copy.trial(7, 100), canTurnOn: true });
    const noDocument = { ...fresh, documentSet: false };
    expect(activateState(true, noDocument)).toEqual({ text: Copy.needsDocument, canTurnOn: false });
  });

  it('says what the first month costs, with the referral discount', () => {
    const state = activateState(true, billing);
    expect(state.canTurnOn).toBe(true);
    expect(state.text).toContain('298,20');
    expect(state.text).toContain('40%');
  });

  it('turns refusals into words and leaves unknown errors to the generic message', () => {
    expect(activateErrorMessage(new ApiError(409, 'setup_fee_unpaid'))).toBe(Copy.feeOpen);
    expect(activateErrorMessage(new ApiError(503, 'billing_off'))).toBe(Copy.billingOff);
    // H-128: the two new blockers.
    expect(activateErrorMessage(new ApiError(409, 'services_required'))).toBe(Copy.needsService);
    expect(activateErrorMessage(new ApiError(409, 'service_without_professional'))).toBe(
      Copy.needsPerformer,
    );
    expect(activateErrorMessage(new ApiError(403))).toBe(Copy.forbidden);
    expect(activateErrorMessage(new ApiError(500))).toBeNull();
    expect(activateErrorMessage(new Error('rede'))).toBeNull();
  });
});
