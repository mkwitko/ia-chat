import { describe, expect, it } from 'vitest';
import { FeatureKey, type FeatureState } from '../features/features-api';
import { automationHub, cardOf, GroupKey } from './automation-hub';
import { Automation, ControlKind, type HubData } from './automation-model';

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
        buttons: ['Confirmar'],
        answerLine: 'Responda CONFIRMAR',
        asksToConfirm: true,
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
        asksToConfirm: false,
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
        asksToConfirm: false,
        optOutLine: null,
        returningKind: null,
        commonKind: null,
      },
    ],
  },
  switches: { confirmation: true, reminders: true, notices: [] },
  anamnesis: { enabled: false, trigger: 'after_first_booking', questions: null },
  templates: { available: true, examples: {}, messages: [] },
};

const card = (data: HubData, key: Automation) => {
  const found = cardOf(automationHub(data), key);
  if (!found) throw new Error(key);
  return found;
};

describe('automationHub', () => {
  it('groups what the plan has by moment and leaves the rest apart (H-293)', () => {
    const hub = automationHub(base);
    expect(hub.groups.map(({ key, cards }) => [key, cards.map((item) => item.key)])).toEqual([
      [GroupKey.booking, [Automation.confirmation, Automation.anamnesisLink]],
      [GroupKey.before, [Automation.reminder]],
      [GroupKey.after, [Automation.noShow]],
      [GroupKey.comeBack, [Automation.followUp]],
    ]);
    expect(hub.locked).toHaveLength(6);
  });

  it('shows one row for the first reminder and one for the shorter ones after it', () => {
    const at = (offsetsMinutes: number[]) => ({
      ...base,
      reminders: { ...base.reminders, offsetsMinutes },
    });
    const three = at([DAY, 120, 60]);
    expect(card(three, Automation.reminder).title).toBe('Lembrete 1 dia antes');
    expect(card(three, Automation.reminderNear).title).toBe(
      'Lembrete 2 horas antes e 1 hora antes',
    );
    expect(cardOf(automationHub(at([DAY])), Automation.reminderNear)).toBeUndefined();
    // No time chosen: the group stays, to choose one.
    const { groups } = automationHub(at([]));
    expect(groups.find(({ key }) => key === GroupKey.before)?.cards).toEqual([]);
  });

  it('locks a feature outside the plan with the plan that has it', () => {
    expect(card(base, Automation.reviewRequest).control).toEqual({ kind: 'locked', plan: PRO });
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

  it('switches the confirmation on its row and the reminders together (H-290)', () => {
    const off = { ...base, switches: { confirmation: true, reminders: false, notices: [] } };
    expect(automationHub(off).remindersOn).toBe(false);
    expect(card(off, Automation.reminder).control).toEqual({
      kind: ControlKind.status,
      on: false,
      target: null,
    });
    expect(card(off, Automation.confirmation).control).toMatchObject({ target: 'confirmation' });
  });

  it('waits for the questions before the anamnesis can be switched', () => {
    expect(card(base, Automation.anamnesisLink)).toMatchObject({ control: { target: null } });
    const question = {
      text: 'O que você espera?',
      kind: 'text' as const,
      options: [],
      enabled: true,
    };
    const ready = { ...base, anamnesis: { ...base.anamnesis, questions: [question] } };
    expect(card(ready, Automation.anamnesisLink).control).toMatchObject({ target: 'anamnesis' });
    expect(card(ready, Automation.anamnesisLink).warning).toBeUndefined();
  });

  it('opens the page of the message, and its settings from there', () => {
    expect(card(base, Automation.reviewRequest)).toMatchObject({
      to: '?editar=mensagem&tipo=reviewRequest',
      setup: '?editar=avaliacao',
    });
    expect(card(base, Automation.followUp).to).toBe('?editar=retomar');
  });

  it('previews the own text with example values (H-212)', () => {
    expect(card(base, Automation.reminder).preview).toBe('Oi Ana!');
  });
});
