import { describe, expect, it } from 'vitest';
import { Feature } from '../features.ts';
import { TemplateRefusal } from './chat-template-checks.ts';
import { templateCard, templateOptions } from './chat-templates.ts';
import { ChangeKind, type Change } from './change.ts';
import { EMPTY_ACCOUNT } from './fixture.ts';

// H-291: a filled form becomes the card without a model. Fictitious account.

const SERVICE = '11111111-1111-4111-8111-111111111111';
const REMINDERS = 'remindersOn';
const OFFER = 'waitlistOffer';
const state = {
  ...EMPTY_ACCOUNT,
  services: [
    {
      id: SERVICE,
      name: 'Consulta',
      durationMinutes: 60,
      priceCents: 18_000,
      visibleToPatient: true,
    },
  ],
};
const setting = (
  key: 'reminders' | 'remindersOn' | 'anamnesis' | 'returnAfterDays',
  value: string,
) => ({ kind: ChangeKind.setting, key, value }) satisfies Change;
const message = (key: 'waitlistOffer' | 'noShow', text: string) =>
  ({ kind: ChangeKind.message, key, text }) satisfies Change;

describe('what the fields offer', () => {
  it('lists the message switches of the plan, and the anamnesis only with questions', () => {
    const { switches } = templateOptions(state);
    const keys = switches.map((one) => one.key);
    expect(keys).toContain('confirmationOn');
    expect(keys).toContain(Feature.noShowFollowUp);
    expect(keys).not.toContain(Feature.reactivation);
    expect(keys).not.toContain('anamnesis');
    expect(switches.find((one) => one.key === REMINDERS)?.on).toBe(true);
  });

  it('carries the text in use and the names it accepts', () => {
    const offer = templateOptions(state).texts.find((one) => one.key === OFFER);
    expect(offer?.text).toContain('{data}');
    expect(offer?.placeholders).toContain('hora');
  });
});

describe('the card', () => {
  it('shows before and after', () => {
    const price = { kind: ChangeKind.service, serviceId: SERVICE, priceCents: 20_000 } as const;
    expect(templateCard([price], state).changes?.[0]).toMatchObject({
      title: 'Serviço Consulta',
      before: expect.stringContaining('180') as string,
      after: expect.stringContaining('200') as string,
    });
  });

  it('leaves out what is already so', () => {
    const changes = [setting('remindersOn', 'on'), setting('reminders', '2880,120')];
    const card = templateCard(changes, state);
    expect(card.changes?.map((one) => one.change)).toEqual([changes[1]]);
    expect(templateCard([setting('remindersOn', 'on')], state).changes).toEqual([]);
  });

  it.each([
    [
      { kind: ChangeKind.service, serviceId: state.today.padEnd(36, '0'), priceCents: 1 },
      'target_missing',
    ],
    [message('waitlistOffer', 'Abriu uma vaga, quer?'), 'missing'],
    [message('noShow', 'Veja https://exemplo.test'), 'link'],
    [setting('returnAfterDays', '0'), TemplateRefusal.invalid],
    [setting('anamnesis', 'on'), TemplateRefusal.invalid],
  ] as const)('refuses %j', (change, reason) => {
    expect(templateCard([change as Change], state)).toEqual({ reason });
  });

  it('takes a text with numbers of its own, and empty as the default', () => {
    expect(
      templateCard([message('noShow', 'Atendo até 19h, vamos remarcar?')], state).changes,
    ).toHaveLength(1);
    expect(templateCard([message('noShow', '')], state).changes).toEqual([]);
  });

  it.each(['30', '45', '120', '1440', '2880', '10080', '10080,1440,60'])(
    'accepts the reminder times %s',
    (value) => {
      expect(templateCard([setting('reminders', value)], state).reason).toBeUndefined();
    },
  );
});
