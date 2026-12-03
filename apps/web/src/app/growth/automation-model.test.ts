import { describe, expect, it } from 'vitest';
import { FeatureKey, type FeatureState } from '../features/features-api';
import { Automation, automationCards, ControlKind, type HubData } from './automation-model';

const PRO = 'pro';
const DAY = 1_440;

const state = (feature: FeatureKey, included: boolean, enabled = false): FeatureState => ({
  feature,
  plan: PRO,
  included,
  enabled,
});

const base: HubData = {
  features: [
    state(FeatureKey.leadFollowUp, true, true),
    state(FeatureKey.noShowFollowUp, true),
    state(FeatureKey.reviewRequest, false),
    state(FeatureKey.pixDeposit, true, true),
    state(FeatureKey.waitlist, false),
  ],
  followUp: {
    feature: state(FeatureKey.leadFollowUp, true),
    days: 2,
    text: null,
    defaultText: 'Oi!',
    defaultDays: 2,
  },
  review: {
    feature: state(FeatureKey.reviewRequest, false),
    delayHours: 3,
    reviewLink: null,
    defaultDelayHours: 3,
  },
  reminders: { offsetsMinutes: [DAY], preview: { confirmation: 'C', first: 'F', near: 'N' } },
};

const card = (data: HubData, key: Automation) => {
  const found = automationCards(data).find((item) => item.key === key);
  if (!found) throw new Error(key);
  return found;
};

describe('automationCards', () => {
  it('shows every automation, in order, even the ones outside the plan', () => {
    expect(automationCards(base).map((item) => item.key)).toEqual(Object.values(Automation));
  });

  it('locks a feature outside the plan with the plan that has it', () => {
    expect(card(base, Automation.review).control).toEqual({ kind: 'locked', plan: PRO });
  });

  it('locks a feature the server did not list', () => {
    expect(card(base, Automation.reactivation).control.kind).toBe('locked');
  });

  it('gives a switch to a feature in the plan', () => {
    const control = card(base, Automation.followUp).control;
    expect(control.kind === ControlKind.switch && control.feature.enabled).toBe(true);
  });

  it('only shows the state of the deposit, whose switch lives on its screen', () => {
    expect(card(base, Automation.depositExpired).control).toEqual({ kind: 'status', on: true });
  });

  it('warns while the follow-up text is not approved and previews the suggestion', () => {
    const followUp = card(base, Automation.followUp);
    expect(followUp.warning).toBeDefined();
    expect(followUp.preview).toBe('Oi!');
    const approved = { ...base, followUp: { ...base.followUp, text: 'Olá!' } };
    expect(card(approved, Automation.followUp).warning).toBeUndefined();
  });

  it('describes reminders in words and turns them off with none', () => {
    expect(card(base, Automation.reminders).when).toBe('1 dia antes');
    const none = { ...base, reminders: { ...base.reminders, offsetsMinutes: [] } };
    expect(card(none, Automation.reminders).control).toEqual({ kind: 'status', on: false });
  });

  it('opens the forms of this screen in place', () => {
    expect(card(base, Automation.review).edit).toBe('?editar=avaliacao');
  });
});
