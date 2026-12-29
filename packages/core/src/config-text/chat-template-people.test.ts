import { describe, expect, it } from 'vitest';
import { Feature } from '../features.ts';
import { ChargeState } from '../patient-payments/types.ts';
import { TemplateRefusal } from './chat-template-checks.ts';
import { templateCard, templateOptions } from './chat-templates.ts';
import type { Change } from './change.ts';
import { BLANK_CLIENT, EMPTY_ACCOUNT, PROFESSIONAL_ID } from './fixture.ts';
import type { ConfigState } from './state.ts';

// H-291, stage 2: the templates about people and about the clinic. Fictitious data.

const ANA = '11111111-1111-4111-8111-111111111111';
const NOBODY = '99999999-9999-4999-8999-999999999999';
const VISIT = '22222222-2222-4222-8222-222222222222';
const TALK = '33333333-3333-4333-8333-333333333333';
const CHARGE = '44444444-4444-4444-8444-444444444444';
const visit = {
  ...{ id: VISIT, contactId: ANA, who: 'Ana Exemplo', attendee: false },
  ...{ serviceId: NOBODY, service: 'Consulta', professionalId: PROFESSIONAL_ID },
  ...{ day: '2027-01-08', time: '15:00', started: false, status: 'scheduled' },
};
const charge = {
  ...{ id: CHARGE, contactId: ANA, amountCents: 15_000, description: 'Consulta' },
  ...{ dueDate: '2027-01-10', status: ChargeState.pending },
};
const state: ConfigState = {
  ...EMPTY_ACCOUNT,
  clients: [{ ...BLANK_CLIENT, id: ANA, name: 'Ana Exemplo', phone: '+5511900008888' }],
  visits: [visit, { ...visit, id: NOBODY, status: 'completed' }],
  conversations: [
    {
      ...{ id: TALK, contactId: ANA, withYou: true, personal: false },
      ...{ waiting: true, urgent: false, since: null },
    },
  ],
  charges: [charge, { ...charge, id: NOBODY, status: ChargeState.paid }],
  playbook: [{ text: 'Pergunte o nome, sempre', enabled: true }],
};
const edit = (field: 'email' | 'tagAdd' | 'period', value: string, contactId = ANA) =>
  ({ kind: 'client_edit', contactId, field, value }) satisfies Change;
const setting = (key: 'usageCap' | 'website' | 'nightlySummary' | 'resumeAfter', value: string) =>
  ({ kind: 'setting', key, value }) satisfies Change;
const step = (target: string) =>
  ({ kind: 'edit', field: 'playbookActive', target, value: 'off' }) satisfies Change;

describe('what the fields offer about people', () => {
  it('only the appointments without a mark and the charges still open', () => {
    const options = templateOptions(state);
    expect(options.visits.map((one) => one.id)).toEqual([VISIT]);
    expect(options.visits[0]?.title).toContain('15:00');
    expect(options.charges.map((one) => one.id)).toEqual([CHARGE]);
    expect(options.talks[0]).toMatchObject({ withYou: true, waiting: true });
  });

  it('the client list is not part of the options', () => {
    expect(templateOptions(state)).not.toHaveProperty('clients');
    expect(
      JSON.stringify(templateOptions({ ...EMPTY_ACCOUNT, clients: state.clients })),
    ).not.toContain('Ana');
  });

  it('closed answers come with their words', () => {
    const { choices, settings } = templateOptions(state);
    expect(choices.autonomy).toContainEqual({ value: 'auto', label: 'Responde sozinho' });
    expect(choices.formality?.map((one) => one.value)).toEqual(['formal', 'informal']);
    expect(settings.autonomy).toBe('approve');
  });
});

describe('the card about people and the clinic', () => {
  it.each([
    [{ kind: 'visit_cancel', appointmentId: VISIT }],
    [{ kind: 'visit_mark', appointmentId: VISIT, outcome: 'no_show' }],
    [{ kind: 'talk_return', conversationId: TALK }],
    [{ kind: 'charge_cancel', chargeId: CHARGE }],
    [edit('email', 'ana@exemplo.test')],
    [edit('period', 'morning')],
    [setting('usageCap', '15050')],
    [setting('website', 'https://exemplo.test')],
    [setting('nightlySummary', '07:30')],
    [setting('resumeAfter', '720')],
    [step('Pergunte o nome, sempre')],
  ] as [Change][])('takes %j', (change) => {
    expect(templateCard([change], state).changes).toHaveLength(1);
  });

  it.each([
    [{ kind: 'visit_cancel', appointmentId: CHARGE }, TemplateRefusal.missing],
    [{ kind: 'talk_return', conversationId: NOBODY }, TemplateRefusal.missing],
    [{ kind: 'charge_cancel', chargeId: VISIT }, TemplateRefusal.missing],
    [edit('email', 'ana@exemplo.test', NOBODY), TemplateRefusal.missing],
    [edit('email', 'ana'), TemplateRefusal.invalid],
    [step('Outra orientação'), TemplateRefusal.missing],
    [setting('website', 'exemplo'), TemplateRefusal.invalid],
  ] as [Change, string][])('refuses %j', (change, reason) => {
    expect(templateCard([change], state)).toEqual({ reason });
  });

  it('labels only with the feature on, and a charge only with the account approved', () => {
    const tag = edit('tagAdd', 'Dor nas costas');
    expect(templateCard([tag], state).reason).toBe(TemplateRefusal.invalid);
    const features = state.features.map((one) =>
      one.feature === Feature.crm ? { ...one, enabled: true } : one,
    );
    expect(templateCard([tag], { ...state, features }).changes).toHaveLength(1);
    const bill = {
      ...{ kind: 'charge_add', contactId: ANA, amountCents: 15_000 },
      ...{ description: 'Consulta', dueDate: '2027-01-10' },
    } as Change;
    expect(templateCard([bill], state).reason).toBe(TemplateRefusal.invalid);
    expect(templateCard([bill], { ...state, paymentsReady: true }).changes).toHaveLength(1);
  });

  it('a word already forbidden, or a ninth rule, does not go to the card', () => {
    const answers = { ...state.tone.answers, neverWords: ['querido'] };
    const word = { kind: 'tone', field: 'neverWord', value: 'querido' } as Change;
    expect(templateCard([word], { ...state, tone: { ...state.tone, answers } }).reason).toBe(
      TemplateRefusal.invalid,
    );
    const playbook = Array.from({ length: 8 }, (_, index) => ({
      text: `Regra ${String(index)}`,
      enabled: true,
    }));
    const rule = { kind: 'playbook_add', text: 'Mais uma' } as Change;
    expect(templateCard([rule], { ...state, playbook }).reason).toBe(TemplateRefusal.invalid);
  });
});
