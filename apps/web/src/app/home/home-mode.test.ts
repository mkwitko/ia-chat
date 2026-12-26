import { describe, expect, it } from 'vitest';
import { HomeMode, homeModeOf, planChosenOf, SetupStep, setupPathOf } from './home-mode';

const NOTHING = { whatsappConnected: false, services: 0, hoursSet: false, planChosen: false };

describe('homeModeOf', () => {
  it('shows the setup path while the assistant is off and nothing happened', () => {
    expect(homeModeOf({ assistantOn: false, hasData: false })).toBe(HomeMode.setup);
  });

  it('welcomes when the assistant is on but nobody came yet', () => {
    expect(homeModeOf({ assistantOn: true, hasData: false })).toBe(HomeMode.waiting);
  });

  it('shows the day as soon as there is data, on or off', () => {
    expect(homeModeOf({ assistantOn: true, hasData: true })).toBe(HomeMode.day);
    expect(homeModeOf({ assistantOn: false, hasData: true })).toBe(HomeMode.day);
  });
});

describe('setupPathOf', () => {
  it('starts with the WhatsApp on a new account', () => {
    const path = setupPathOf(NOTHING);
    expect(path.next).toBe(SetupStep.whatsapp);
    expect(path.done).toBe(0);
    expect(path.steps).toHaveLength(5);
  });

  it('points at the first step not done, not the last one done', () => {
    const path = setupPathOf({ ...NOTHING, whatsappConnected: true, hoursSet: true });
    expect(path.next).toBe(SetupStep.services);
    expect(path.done).toBe(2);
  });

  it('ends with turning the assistant on', () => {
    const path = setupPathOf({
      whatsappConnected: true,
      services: 2,
      hoursSet: true,
      planChosen: true,
    });
    expect(path.next).toBe(SetupStep.activate);
    expect(path.done).toBe(4);
  });

  it('leaves the plan out when nothing is charged', () => {
    const path = setupPathOf({ ...NOTHING, planChosen: null });
    expect(path.steps.map((item) => item.step)).not.toContain(SetupStep.plan);
  });
});

describe('planChosenOf', () => {
  const billing = {
    enabled: true,
    subscribed: false,
    awaitingActivation: false,
    setupFeeDue: true,
    trialAvailable: false,
  };

  it('is left out when nothing is charged', () => {
    expect(planChosenOf({ ...billing, enabled: false })).toBeNull();
    expect(planChosenOf(undefined)).toBeNull();
  });

  it('is open while the setup fee is due and no plan was chosen', () => {
    expect(planChosenOf(billing)).toBe(false);
  });

  it('is done once the plan waits for the activation', () => {
    expect(planChosenOf({ ...billing, awaitingActivation: true })).toBe(true);
  });
});
