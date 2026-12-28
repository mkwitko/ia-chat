import { describe, expect, it } from 'vitest';
import { ChangeKind, ProfileField, applyBodySchema, type Change } from './change.ts';
import { describeChange } from './describe.ts';
import { acceptChanges, type Raw } from './model.ts';
import { DEFAULT_ANSWERS } from '../tone/tone.ts';
import { priceInText } from './numbers.ts';
import { requestFor } from './requests.ts';
import type { ConfigState } from './state.ts';

// H-109: the model proposes, the code accepts only what the owner's own words back, the owner
// approves, and the request is the one the normal form sends.

const SERVICE = '11111111-1111-4111-8111-111111111111';
const FAQ = '22222222-2222-4222-8222-222222222222';
const STATE: ConfigState = {
  today: '2027-01-04',
  services: [
    {
      id: SERVICE,
      name: 'Sessão',
      durationMinutes: 45,
      priceCents: 18_000,
      visibleToPatient: true,
    },
  ],
  rules: [
    { weekday: 5, start: '08:00', end: '17:00' },
    { weekday: 1, start: '08:00', end: '12:00' },
  ],
  knowledge: [{ id: FAQ, question: 'Tem estacionamento?', answer: 'Não.' }],
  profile: { name: 'Consultório Exemplo', cancelNoticeMinutes: 120, businessProfile: { a: 1 } },
  nearVisits: false,
  place: null,
  tone: { professionalName: 'Dr. Exemplo', answers: DEFAULT_ANSWERS, examples: [] },
};

const BLANK: Omit<Raw, 'kind'> = {
  weekday: null,
  windows: null,
  serviceId: null,
  priceCents: null,
  durationMinutes: null,
  fromDay: null,
  toDay: null,
  fromTime: null,
  toTime: null,
  reason: null,
  knowledgeId: null,
  question: null,
  answer: null,
  profileField: null,
  profileValue: null,
  serviceName: null,
  placeField: null,
  placeValue: null,
  enabled: null,
  toneField: null,
  toneValue: null,
};
const raw = (change: Partial<Raw> & Pick<Raw, 'kind'>): Raw => ({ ...BLANK, ...change });
const accept = (text: string, ...changes: Raw[]) => acceptChanges(changes, { text, state: STATE });

describe('numbers backed by the owner words', () => {
  it('reais or cents both count, a invented value does not', () => {
    expect(priceInText(20_000, 'aumenta a sessão para R$ 200')).toBe(true);
    expect(priceInText(20_050, 'aumenta para R$ 200,50')).toBe(true);
    expect(priceInText(20_000, 'aumenta um pouco')).toBe(false);
    expect(priceInText(19_900, 'aumenta a sessão para R$ 200')).toBe(false);
  });
});

describe('acceptChanges', () => {
  it('accepts a price the owner said, for a service on the list', () => {
    const price = raw({ kind: ChangeKind.service, serviceId: SERVICE, priceCents: 20_000 });
    expect(accept('aumenta a sessão para R$ 200', price)).toEqual([
      { kind: ChangeKind.service, serviceId: SERVICE, priceCents: 20_000 },
    ]);
  });

  it('refuses a price the sentence does not hold, or a service that is not theirs', () => {
    const price = raw({ kind: ChangeKind.service, serviceId: SERVICE, priceCents: 20_000 });
    expect(accept('aumenta a sessão', price)).toBeNull();
    const other = raw({ kind: ChangeKind.service, serviceId: FAQ, priceCents: 20_000 });
    expect(accept('aumenta a sessão para 200', other)).toBeNull();
  });

  it('accepts new windows for a weekday and refuses overlapping ones', () => {
    const windows = [{ start: '08:00', end: '18:00' }];
    const ok = raw({ kind: ChangeKind.availability, weekday: 5, windows });
    expect(accept('mude sexta para 18h', ok)).toHaveLength(1);
    const overlap = raw({
      kind: ChangeKind.availability,
      weekday: 5,
      windows: [
        { start: '08:00', end: '12:00' },
        { start: '11:00', end: '18:00' },
      ],
    });
    expect(accept('sexta', overlap)).toBeNull();
  });

  it('refuses a day off in the past or with only one clock time', () => {
    const past = raw({ kind: ChangeKind.timeOff, fromDay: '2027-01-01', toDay: '2027-01-01' });
    expect(accept('não atendo dia 1', past)).toBeNull();
    const half = raw({
      kind: ChangeKind.timeOff,
      fromDay: '2027-01-24',
      toDay: '2027-01-24',
      fromTime: '08:00',
    });
    expect(accept('não atendo dia 24 de manhã', half)).toBeNull();
    const day = raw({ kind: ChangeKind.timeOff, fromDay: '2027-01-24', toDay: '2027-01-24' });
    expect(accept('não atendo dia 24', day)).toEqual([
      { kind: ChangeKind.timeOff, fromDay: '2027-01-24', toDay: '2027-01-24' },
    ]);
  });

  it('refuses an FAQ answer carrying a number the owner never said', () => {
    const faq = raw({
      kind: ChangeKind.faqAdd,
      question: 'Quanto custa?',
      answer: 'A sessão custa 250 reais.',
    });
    expect(accept('responde que a sessão custa 200', faq)).toBeNull();
    expect(accept('responde que a sessão custa 250 reais', faq)).toHaveLength(1);
  });

  it('refuses a profile name the owner did not write, and notice minutes not said', () => {
    const name = raw({
      kind: ChangeKind.profile,
      profileField: ProfileField.name,
      profileValue: 'Clínica Outra',
    });
    expect(accept('muda o nome para Clínica Nova', name)).toBeNull();
    const notice = raw({
      kind: ChangeKind.profile,
      profileField: ProfileField.cancelNoticeMinutes,
      profileValue: '1440',
    });
    expect(accept('cancelar só com 1440 minutos de aviso', notice)).toHaveLength(1);
    expect(accept('só com 24 horas de aviso', notice)).toHaveLength(1);
    expect(accept('cancelar com antecedência', notice)).toBeNull();
  });

  it('nothing when there is no change, or any change fails', () => {
    expect(accept('x')).toBeNull();
    const good = raw({ kind: ChangeKind.timeOff, fromDay: '2027-01-24', toDay: '2027-01-24' });
    const bad = raw({ kind: ChangeKind.service, serviceId: SERVICE, priceCents: 1 });
    expect(accept('dia 24', good, bad)).toBeNull();
  });
});

describe('describe and request', () => {
  it('shows before and after, and sends the same request the form sends', () => {
    const change = {
      kind: ChangeKind.service,
      serviceId: SERVICE,
      priceCents: 20_000,
    } as const;
    expect(describeChange(change, STATE)).toEqual({
      title: 'Serviço Sessão',
      before: 'R$ 180,00',
      after: 'R$ 200,00',
    });
    expect(requestFor(change, STATE)).toEqual({
      method: 'PUT',
      url: `/api/services/${SERVICE}`,
      payload: { name: 'Sessão', visibleToPatient: true, durationMinutes: 45, priceCents: 20_000 },
    });
  });

  it('a weekday change replaces only that weekday in the whole-week request', () => {
    const change: Change = {
      kind: ChangeKind.availability,
      weekday: 5,
      windows: [{ start: '08:00', end: '18:00' }],
    };
    expect(describeChange(change, STATE)).toMatchObject({
      title: 'Horário de sexta',
      before: '08:00 às 17:00',
      after: '08:00 às 18:00',
    });
    expect(requestFor(change, STATE)?.payload).toEqual({
      rules: [
        { weekday: 1, start: '08:00', end: '12:00' },
        { weekday: 5, start: '08:00', end: '18:00' },
      ],
    });
  });

  it('a target that vanished gives no request', () => {
    const change = { kind: ChangeKind.faqEdit, knowledgeId: SERVICE, answer: 'Sim.' } as const;
    expect(requestFor(change, STATE)).toBeNull();
  });

  it('the apply body refuses unknown kinds and an empty list', () => {
    expect(applyBodySchema.safeParse({ changes: [] }).success).toBe(false);
    expect(applyBodySchema.safeParse({ changes: [{ kind: 'drop_table' }] }).success).toBe(false);
  });
});
