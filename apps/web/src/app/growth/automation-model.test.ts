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
  returnAlert: { feature: state(FeatureKey.returnAlert, false), days: 30, defaultDays: 30 },
  reminders: { offsetsMinutes: [DAY], preview: { confirmation: 'C', first: 'F', near: 'N' } },
  autoMessages: {
    examples: { nome: 'Ana' },
    messages: [
      {
        kind: 'reminder',
        custom: 'Oi {nome}!',
        defaultText: 'Lembrete',
        placeholders: ['nome'],
        outsideText: 'Modelo',
        buttons: ['Confirmar', 'Remarcar'],
        answerLine: 'Responda CONFIRMAR',
        optOutLine: null,
        returningKind: null,
        commonKind: null,
      },
      {
        kind: 'riskReminder',
        custom: null,
        defaultText: 'Reforço',
        placeholders: [],
        outsideText: 'Modelo reforço',
        buttons: null,
        answerLine: null,
        optOutLine: null,
        returningKind: null,
        commonKind: null,
      },
      {
        kind: 'reminderNear',
        custom: null,
        defaultText: 'Chegando',
        placeholders: [],
        outsideText: null,
        buttons: null,
        answerLine: null,
        optOutLine: null,
        returningKind: null,
        commonKind: null,
      },
    ],
  },
  switches: { confirmation: true, reminders: true },
  anamnesis: { enabled: false, trigger: 'after_first_booking', questions: null },
  templates: { available: true, examples: {}, messages: [] },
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

  it('shows the state of a feature in the plan, with the feature to switch', () => {
    const on = { kind: ControlKind.status, on: true, target: FeatureKey.leadFollowUp };
    expect(card(base, Automation.followUp).control).toEqual(on);
    expect(card(base, Automation.noShow).control).toEqual({
      kind: ControlKind.status,
      on: false,
      target: FeatureKey.noShowFollowUp,
    });
  });

  it('warns while the follow-up text is not approved and previews the suggestion', () => {
    const followUp = card(base, Automation.followUp);
    expect(followUp.warning).toBeDefined();
    expect(followUp.preview).toBe('Oi!');
    const approved = { ...base, followUp: { ...base.followUp, text: 'Olá!' } };
    expect(card(approved, Automation.followUp).warning).toBeUndefined();
  });

  it('switches the confirmation and the reminders on the card (H-290)', () => {
    expect(card(base, Automation.reminders).when).toBe('1 dia antes');
    const off = { ...base, switches: { confirmation: true, reminders: false } };
    expect(card(off, Automation.reminders).control).toEqual({
      kind: ControlKind.status,
      on: false,
      target: 'reminders',
    });
    expect(card(off, Automation.confirmation).control).toMatchObject({ on: true });
  });

  it('waits for the questions before the anamnesis can be switched', () => {
    expect(card(base, Automation.anamnesis)).toMatchObject({ control: { target: null } });
    const question = {
      text: 'O que você espera?',
      kind: 'text' as const,
      options: [],
      enabled: true,
    };
    const ready = { ...base, anamnesis: { ...base.anamnesis, questions: [question] } };
    expect(card(ready, Automation.anamnesis).control).toMatchObject({ target: 'anamnesis' });
    expect(card(ready, Automation.anamnesis).warning).toBeUndefined();
  });

  it('opens the forms of this screen in place', () => {
    expect(card(base, Automation.review).edit).toBe('?editar=avaliacao');
  });

  it('previews the own text with example values and lists which version goes when (H-212)', () => {
    const reminders = card(base, Automation.reminders);
    expect(reminders.preview).toBe('Oi Ana!');
    expect(reminders.own).toBe(true);
    expect(reminders.outside).toBe('Modelo');
    expect(reminders.buttons).toEqual(['Confirmar', 'Remarcar']);
    expect(reminders.texts?.map((item) => item.kind)).toEqual([
      'reminder',
      'riskReminder',
      'reminderNear',
    ]);
    expect(reminders.texts?.[0]?.to).toBe('?editar=texto&tipo=reminder');
  });
});
