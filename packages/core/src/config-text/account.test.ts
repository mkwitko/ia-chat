import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { describeChange } from './describe.ts';
import { BLANK_CHANGE, EMPTY_ACCOUNT, PROFESSIONAL_ID } from './fixture.ts';
import { acceptChanges, chatTurnSchema, type Raw } from './model.ts';
import { requestFor } from './requests.ts';
import { withDigits } from './spelled.ts';
import { numbersIn, minutesInText } from './numbers.ts';
import type { ConfigState } from './state.ts';

// H-277: the changes that make the settings chat complete. Fictitious data.

const SERVICE = '11111111-1111-4111-8111-111111111111';
const DISCOUNT = '33333333-3333-4333-8333-333333333333';
const OTHER = '66666666-6666-4666-8666-666666666666';
const EXCEPTIONS = '/api/availability/exceptions';
const STATE: ConfigState = {
  ...EMPTY_ACCOUNT,
  services: [
    {
      id: SERVICE,
      name: 'Sessão',
      durationMinutes: 45,
      priceCents: 18_000,
      visibleToPatient: true,
    },
  ],
  playbook: [{ text: 'Seja breve.', enabled: true }],
  discounts: [
    {
      id: DISCOUNT,
      serviceId: null,
      kind: 'percent',
      value: 10,
      condition: 'à vista',
      active: true,
    },
  ],
};
type Partly = Partial<Raw> & Pick<Raw, 'kind'>;
const accept = (text: string, change: Partly, state = STATE) =>
  acceptChanges([{ ...BLANK_CHANGE, ...change }], { text: withDigits(text), state })?.[0] ?? null;
const request = (text: string, change: Partly, state = STATE) => {
  const accepted = accept(text, change, state);
  return accepted && requestFor(accepted, state);
};
const shown = (text: string, change: Partly, state = STATE) => {
  const accepted = accept(text, change, state);
  return accepted && describeChange(accepted, state);
};

describe('numbers said in words', () => {
  it.each([
    ['duzentos e cinquenta reais', [250]],
    ['trezentos e vinte e cinco', [325]],
    ['das oito às doze', [8, 12]],
    ['quarenta e cinco minutos', [45]],
  ])('%s', (text, numbers) => {
    expect([...numbersIn(withDigits(text))]).toEqual(numbers);
  });
  it('spans of time', () => {
    expect(minutesInText(120, withDigits('duas horas antes'))).toBe(true);
    expect(minutesInText(2_880, withDigits('dois dias antes'))).toBe(true);
    expect(minutesInText(1_440, 'na véspera')).toBe(true);
  });
});

describe('what the model answers', () => {
  it('a field left out reads as null; the format asked for still requires them all', () => {
    const change = { kind: 'setting', setting: 'privateOnly', value: 'on' };
    const turn = chatTurnSchema.parse({ reply: 'Confira.', changes: [change], screens: [] });
    expect(turn.changes[0]).toEqual({ ...BLANK_CHANGE, ...change });
    const { properties } = z.toJSONSchema(chatTurnSchema, { io: 'input' });
    const items = (properties?.changes as { items: { required: string[] } }).items;
    expect(items.required).toHaveLength(Object.keys(BLANK_CHANGE).length + 1);
  });
});

describe('settings', () => {
  const kind = 'setting';
  it.each([
    ['aceito pix e dinheiro', 'paymentMethods', 'pix,cash', true],
    ['aceito pix', 'paymentMethods', 'pix,bitcoin', false],
    ['meu site é exemplo.com.br', 'website', 'https://exemplo.com.br', true],
    ['tenho site', 'website', 'https://exemplo.com.br', false],
    ['meu número é 11 99999-0000', 'phone', '(11) 99999-0000', true],
    ['muda o telefone', 'phone', '(11) 99999-0000', false],
    ['lembra um dia antes e duas horas antes', 'reminders', '1440,120', true],
    ['lembra um dia antes', 'reminders', '1440,120', false],
    ['tira os lembretes', 'reminders', '', true],
    ['chama de volta depois de 45 dias', 'returnAfterDays', '45', true],
    ['chama de volta depois de 400 dias', 'returnAfterDays', '400', false],
    ['resumo às 7 e meia', 'dailySummary', '07:30', true],
    ['resumo às oito da noite', 'nightlySummary', '20:00', true],
    ['muda a hora do resumo', 'nightlySummary', '21:00', false],
    ['pode responder sozinho', 'autonomy', 'auto', true],
    ['pode responder sozinho', 'autonomy', 'sozinho', false],
    ['chama ele de Bia', 'assistantName', 'Bia', true],
    ['muda o nome dele', 'assistantName', 'Bia', false],
  ] as const)('"%s" -> %s = "%s": %s', (...[text, setting, value, ok]) => {
    expect(accept(text, { kind, setting, value }) !== null).toBe(ok);
  });

  it('the profile keeps its other fields', () => {
    const state = {
      ...STATE,
      profile: { ...STATE.profile, businessProfile: { audience: 'Adultos' } },
    };
    const change = { kind, setting: 'insurances', value: 'Unimed' } as const;
    expect(request('atendo Unimed', change, state)?.payload).toMatchObject({
      name: 'Consultório Exemplo',
      profile: { audience: 'Adultos', insurances: 'Unimed' },
    });
  });

  it('days for the lead message also show the text that saving approves (H-44)', () => {
    const change = { kind, setting: 'leadFollowUpDays', value: '3' } as const;
    expect(shown('retoma depois de 3 dias', change)?.after).toContain('aprova a mensagem');
  });
});

describe('behaviour, features and messages', () => {
  it('a correction becomes a step of the roteiro; the ninth does not fit', () => {
    const change = { kind: 'playbook_add', value: 'Não pergunte o e-mail.' } as const;
    expect(request('ele não devia perguntar o e-mail', change)?.payload).toEqual({
      steps: [...STATE.playbook, { text: 'Não pergunte o e-mail.', enabled: true }],
    });
    expect(shown('ele não devia perguntar o e-mail', change)?.before).toContain('1 no roteiro');
    const full = Array.from({ length: 8 }, () => ({ text: 'x', enabled: true }));
    expect(accept('não pergunta o e-mail', change, { ...STATE, playbook: full })).toBeNull();
  });

  it('a feature outside the plan cannot be turned on', () => {
    const on = { kind: 'feature', enabled: true } as const;
    expect(accept('liga', { ...on, feature: 'waitlist' })).not.toBeNull();
    expect(accept('liga', { ...on, feature: 'reactivation' })).toBeNull();
  });

  it('a message keeps to the rules of its own screen', () => {
    const base = { kind: 'message', message: 'reminder' } as const;
    expect(accept('muda', { ...base, value: 'Oi {nome}, até {hora}!' })).not.toBeNull();
    expect(accept('muda', { ...base, value: 'Oi {apelido}!' })).toBeNull();
    expect(accept('muda', { ...base, value: 'Veja em www.exemplo.com' })).toBeNull();
    expect(accept('muda', { ...base, message: 'lead', value: '' })).toBeNull();
    const recovery = { ...base, message: 'recovery_no_show', value: '' } as const;
    expect(shown('para com essa', recovery)?.after).toBe('não envia');
  });
});

describe('services, prices and places', () => {
  it('a detail keeps the price; the name must be said', () => {
    const detail = { kind: 'service_detail', serviceId: SERVICE } as const;
    const attire = { ...detail, detail: 'attire', value: 'Roupa confortável' } as const;
    expect(request('roupa confortável', attire)?.payload).toMatchObject({
      priceCents: 18_000,
      attire: 'Roupa confortável',
    });
    expect(accept('muda o nome', { ...detail, detail: 'name', value: 'Consulta' })).toBeNull();
  });

  it('a discount is percent or value, said by the owner', () => {
    const add = { kind: 'discount_add', condition: 'à vista' } as const;
    expect(shown('10% à vista', { ...add, percent: 10 })?.after).toBe(
      '10% em todos os serviços (à vista)',
    );
    expect(accept('desconto à vista', { ...add, percent: 10 })).toBeNull();
    expect(accept('10% ou 20 reais', { ...add, percent: 10, priceCents: 2_000 })).toBeNull();
  });

  it('a package joins the others', () => {
    const add = {
      kind: 'package_add',
      serviceName: 'Pacote 5',
      priceCents: 80_000,
      sessions: 5,
    } as const;
    expect(request('pacote 5 sessões por 800', add)?.payload).toMatchObject({
      profile: { packages: [{ name: 'Pacote 5', priceCents: 80_000, sessions: 5 }] },
    });
    expect(accept('pacote de 5 sessões', add)).toBeNull();
  });

  it('removes only what is on the list', () => {
    const remove = { kind: 'remove', remove: 'discount' } as const;
    expect(request('tira', { ...remove, target: DISCOUNT })).toEqual({
      method: 'DELETE',
      url: `/api/discounts/${DISCOUNT}`,
    });
    expect(accept('tira', { ...remove, target: OTHER })).toBeNull();
    const step = { kind: 'remove', remove: 'playbook_step', target: 'Seja breve.' } as const;
    expect(request('tira', step)?.payload).toEqual({ steps: [] });
  });
});

describe('agenda', () => {
  const windows = [{ start: '08:00', end: '12:00' }];
  it('one date gets its own hours and leaves "sob consulta"', () => {
    const [first] = STATE.professionals;
    const exceptions = { weekdays: [6], dates: ['2027-01-09'], overrides: [] };
    const state = { ...STATE, professionals: first ? [{ ...first, exceptions }] : [] };
    const change = { kind: 'date_hours', fromDay: '2027-01-09', windows } as const;
    expect(request('dia 9 das 8 às 12', change, state)).toMatchObject({
      url: EXCEPTIONS,
      payload: { weekdays: [6], dates: [], overrides: [{ date: '2027-01-09', windows }] },
    });
  });

  it('"sob consulta" is a weekday or a date, never both', () => {
    const change = { kind: 'on_request', weekday: 6, enabled: true } as const;
    expect(request('sábado eu combino', change)?.payload).toMatchObject({ weekdays: [6] });
    expect(accept('sábado', { ...change, fromDay: '2027-01-09' })).toBeNull();
  });

  it('with two professionals the owner must say whose agenda it is', () => {
    const [first] = STATE.professionals;
    const rules = [{ weekday: 1, start: '14:00', end: '18:00' }];
    const second = { ...first, id: OTHER, name: 'Ana', rules };
    const state = { ...STATE, professionals: [first, second] } as ConfigState;
    const change = { kind: 'availability', weekday: 5, windows } as const;
    expect(accept('sexta das 8 às 12', change, state)).toBeNull();
    const named = { ...change, professionalId: OTHER };
    expect(shown('Ana na sexta das 8 às 12', named, state)?.title).toBe('Horário de sexta, de Ana');
    expect(request('Ana na sexta das 8 às 12', named, state)?.payload).toEqual({
      professionalId: OTHER,
      rules: [...rules, { weekday: 5, start: '08:00', end: '12:00' }],
    });
    expect(accept('sexta', { ...change, professionalId: PROFESSIONAL_ID }, state)).not.toBeNull();
  });
});
