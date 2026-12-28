import { describe, expect, it } from 'vitest';
import { describeChange } from './describe.ts';
import { BLANK_CHANGE, EMPTY_ACCOUNT, PROFESSIONAL_ID } from './fixture.ts';
import { officialKey } from './message-texts.ts';
import { acceptChanges, type Raw } from './model.ts';
import { withOfficial } from './official-texts.ts';
import { requestFor } from './requests.ts';
import type { ConfigState } from './state.ts';

const id = (last: number) => `11111111-1111-4111-8111-11111111111${String(last)}`;
const service = (last: number, name: string) => ({
  id: id(last),
  name,
  durationMinutes: 40,
  priceCents: 10_000,
  visibleToPatient: true,
});
const rule = {
  serviceId: null,
  kind: 'percent',
  value: 10,
  condition: null,
  active: true,
} as const;
const state: ConfigState = {
  ...EMPTY_ACCOUNT,
  services: [service(1, 'Sessão'), service(2, 'Avaliação')],
  profile: {
    ...EMPTY_ACCOUNT.profile,
    businessProfile: { packages: [{ name: 'Pacote', priceCents: 80_000, returnAfterDays: 30 }] },
  },
  discounts: [{ id: id(3), ...rule }],
};
const propose = (text: string, raw: Partial<Raw> & Pick<Raw, 'kind'>, now = state) =>
  acceptChanges([{ ...BLANK_CHANGE, ...raw }], { text, state: now })?.map((change) => ({
    ...describeChange(change, now),
    request: requestFor(change, now),
  }))[0];

describe('edit (H-288)', () => {
  const price = { kind: 'edit', edit: 'packagePrice', target: 'Pacote', value: '90000' } as const;

  it('changes one field and keeps the others', () => {
    expect(propose('o pacote agora é 900', price)).toMatchObject({
      title: 'Preço do pacote: Pacote',
      before: 'R$ 800,00',
      after: 'R$ 900,00',
      request: {
        payload: {
          profile: { packages: [{ name: 'Pacote', priceCents: 90_000, returnAfterDays: 30 }] },
        },
      },
    });
  });

  it('refuses a number the owner did not write, a wrong value and an unknown target', () => {
    expect(propose('aumenta o pacote', price)).toBeUndefined();
    expect(propose('o pacote agora é 900', { ...price, value: 'R$ 900' })).toBeUndefined();
    expect(propose('o pacote agora é 900', { ...price, target: 'Outro' })).toBeUndefined();
    const percent = { kind: 'edit', edit: 'discountPercent', target: id(3), value: '100' } as const;
    expect(propose('desconto de 100', percent)).toBeUndefined();
  });

  it('takes the name where there is an id, and a question changed as an answer', () => {
    const rename = { kind: 'edit', edit: 'professionalName', value: 'Dra. Nova' } as const;
    const named = propose('agora é Dra. Nova', { ...rename, target: 'dr. exemplo' });
    expect(named?.request?.url).toBe(`/api/professionals/${PROFESSIONAL_ID}`);
    const knowledge = [{ id: id(4), question: 'Tem estacionamento?', answer: 'Não.' }];
    const faq = { kind: 'faq_edit', knowledgeId: id(4), question: 'Onde paro o carro?' } as const;
    const now = { ...state, knowledge };
    expect(propose('muda para Onde paro o carro?', faq, now)?.request?.payload).toEqual({
      question: 'Onde paro o carro?',
      answer: 'Não.',
    });
    // The answer it already has would be a card that changes nothing.
    const same = { kind: 'faq_edit', knowledgeId: id(4), answer: 'Não.' } as const;
    expect(propose('Não.', same, now)).toBeUndefined();
  });

  it('a discount goes from a percentage to a price', () => {
    const change = { kind: 'edit', edit: 'discountPrice', target: id(3), value: '2000' } as const;
    expect(propose('o desconto agora é 20 reais', change)).toMatchObject({
      before: '10%',
      after: 'R$ 20,00',
      request: { payload: { kind: 'fixed', value: 2_000, active: true } },
    });
  });
});

describe('who performs each service (H-45, H-288)', () => {
  const stop = (last: number) =>
    ({
      kind: 'who_does',
      professionalId: PROFESSIONAL_ID,
      serviceId: id(last),
      enabled: false,
    }) as const;
  const doing = (...serviceIds: string[]): ConfigState => ({
    ...state,
    professionals: state.professionals.map((one) => ({ ...one, serviceIds })),
  });

  it('taking one from "all" leaves the others; having all again is "all"', () => {
    expect(propose('não faço avaliação', stop(2))).toMatchObject({
      before: 'faz',
      after: 'não faz',
      request: { payload: { serviceIds: [id(1)] } },
    });
    const back = propose('faço avaliação', { ...stop(2), enabled: true }, doing(id(1)));
    expect(back?.request?.payload).toEqual({ serviceIds: [] });
  });

  it('never leaves someone with none: an empty list would mean all', () => {
    expect(propose('não faço sessão', stop(1), doing(id(1)))).toBeUndefined();
  });
});

describe('settings and tone that were only on their screens (H-288)', () => {
  it('the anamnesis turns on only with questions the owner saved', () => {
    const on = { kind: 'setting', setting: 'anamnesis', value: 'on' } as const;
    expect(propose('liga a anamnese', on)).toBeUndefined();
    const questions = [
      { text: 'O que você espera?', kind: 'text' as const, options: [], enabled: true },
    ];
    const saved = { ...state, anamnesis: { ...state.anamnesis, questions } };
    expect(propose('liga a anamnese', on, saved)?.request?.payload).toMatchObject({
      enabled: true,
      questions,
    });
  });

  it('the spending limit says what happens when it is reached', () => {
    const cap = { kind: 'setting', setting: 'usageCap', value: '10000' } as const;
    expect(propose('no máximo 100 reais', cap)?.after).toContain('para de responder');
    expect(propose('sem limite', { ...cap, value: '' })).toMatchObject({
      after: 'sem limite',
      request: { payload: { capCents: null } },
    });
  });

  it('an example is the owner own message, word for word', () => {
    const example = { kind: 'tone', toneField: 'example', toneValue: 'Oi, tudo bem?' } as const;
    expect(propose('eu escrevo assim: Oi, tudo bem?', example)?.request?.payload).toMatchObject({
      examples: ['oi', 'Oi, tudo bem?'],
    });
    expect(propose('aprende meu jeito', example)).toBeUndefined();
  });

  it('signs with a name, and stops', () => {
    const sign = { kind: 'tone', toneField: 'signature', toneValue: 'Dra. Ana' } as const;
    expect(propose('assina como Dra. Ana', sign)?.after).toBe('Dra. Ana');
    const stop = propose('não assina mais', { ...sign, toneValue: 'none' });
    expect(stop?.request?.payload).toMatchObject({ answers: { signature: 'none' } });
  });
});

describe('the version Meta approves (H-288)', () => {
  const key = officialKey('reminder');
  const official: ConfigState = {
    ...state,
    messages: {
      ...state.messages,
      texts: [...state.messages.texts, { key, custom: null, defaultText: 'Padrão' }],
    },
  };
  const message = (text: string) => ({ kind: 'message', key: 'reminder', text }) as const;

  it('goes along with the text, only on the official WhatsApp', () => {
    const text = 'Oi {nome}, sua sessão é às {hora}, até lá!';
    expect(withOfficial([message(text)], state).changes).toHaveLength(1);
    const { changes } = withOfficial([message(text)], official);
    expect(changes).toHaveLength(2);
    const [, second] = changes;
    if (!second) throw new Error('missing');
    expect(describeChange(second, official).after).toContain('Meta aprovar');
    expect(requestFor(second, official)).toMatchObject({
      url: '/api/notifications/message-templates',
      payload: { kind: 'reminder', text },
    });
  });

  it('a text Meta would refuse changes only the common message, and says so', () => {
    const { changes, notes } = withOfficial([message('{hora} é a sua hora')], official);
    expect(changes).toHaveLength(1);
    expect(notes[0]).toContain('versão oficial');
  });
});
