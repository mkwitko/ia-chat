import { describe, expect, it } from 'vitest';
import { Feature } from '../features.ts';
import { clientChanges } from './client-changes.ts';
import { describeChange } from './describe.ts';
import { BLANK_CHANGE, BLANK_CLIENT, EMPTY_ACCOUNT } from './fixture.ts';
import type { Raw } from './model.ts';
import { requestFor } from './requests.ts';
import type { ClientRef, ConfigState } from './state.ts';

const ON: ReadonlySet<string> = new Set([Feature.crm, Feature.packageBalance]);
const OLD = '11111111-1111-4111-8111-111111111111';
const NEW = '22222222-2222-4222-8222-222222222222';
const ana: ClientRef = {
  ...BLANK_CLIENT,
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Ana Fictícia',
  phone: '+5511900001111',
  preferredWeekdays: [1],
  tags: ['VIP'],
  packages: [
    { id: OLD, name: 'Dez sessões', sessions: 10, used: 9 },
    { id: NEW, name: 'Dez sessões', sessions: 10, used: 0 },
  ],
};
const state: ConfigState = {
  ...EMPTY_ACCOUNT,
  features: EMPTY_ACCOUNT.features.map((one) => ({ ...one, enabled: ON.has(one.feature) })),
  profile: {
    ...EMPTY_ACCOUNT.profile,
    businessProfile: { packages: [{ name: 'Bem-estar', sessions: 5, priceCents: 80_000 }] },
  },
  clients: [ana],
};
const ask = (text: string, raw: Partial<Raw> & Pick<Raw, 'kind'>, now = state) => {
  const { changes, notes } = clientChanges([{ ...BLANK_CHANGE, clients: ['Ana'], ...raw }], {
    text,
    state: now,
  });
  const cards = changes.map((change) => ({
    ...describeChange(change, now),
    request: requestFor(change, now),
  }));
  return { cards, notes };
};
type Edit = [field: Raw['clientField'], value: string];
const edit = (text: string, [clientField, value]: Edit, now = state) =>
  ask(text, { kind: 'client_edit', clientField, value }, now);
const URL = `/api/customers/${ana.id}`;

describe('a client file from the chat (H-286)', () => {
  it('saves one preference and keeps the others', () => {
    expect(edit('a ana prefere de manhã', ['period', 'morning']).cards).toEqual([
      {
        title: 'Ana Fictícia (final 1111): período preferido',
        before: 'sem preferência',
        after: 'manhã',
        request: {
          method: 'PUT',
          url: `${URL}/preferences`,
          payload: { callName: null, preferredPeriod: 'morning', preferredWeekdays: [1] },
        },
      },
    ]);
    const [card] = edit('a ana só terça e quinta', ['weekdays', '4,2']).cards;
    expect(card).toMatchObject({ before: 'segunda', after: 'terça, quinta' });
  });

  it('adds and removes one tag, whatever its case', () => {
    const [added] = edit('etiqueta mensal na ana', ['tagAdd', 'mensal']).cards;
    expect(added?.request?.payload).toEqual({ tags: ['VIP', 'mensal'] });
    expect(edit('etiqueta vip na ana', ['tagAdd', 'vip']).cards).toEqual([]);
    const [gone] = edit('tira o vip da ana', ['tagRemove', 'vip']).cards;
    expect(gone).toMatchObject({ before: 'VIP', after: 'nenhuma' });
  });

  it.each([
    ['name', 'Outra Pessoa'],
    ['email', 'outra@exemplo.test'],
    ['email', 'não é e-mail'],
    ['callName', 'Naninha'],
    ['weekdays', '9'],
    ['origin', 'imported'],
    ['lost', 'briga'],
    ['optOut', 'off'],
  ] as const)('refuses what the owner did not say or does not exist: %s %s', (field, value) => {
    const { cards, notes } = edit('muda isso na ana', [field, value]);
    expect(cards).toEqual([]);
    expect(notes[0]).toContain('Ana Fictícia');
  });

  it('marks as lost, undoes it, and stops the automatic messages', () => {
    const [lost] = edit('a ana não volta, achou caro', ['lost', 'price']).cards;
    expect(lost?.request?.payload).toEqual({ stage: 'lost', lostReason: 'price' });
    const now = { ...state, clients: [{ ...ana, lostReason: 'price', optedOut: true }] };
    const [back] = edit('a ana voltou', ['lost', ''], now).cards;
    expect(back?.request?.payload).toEqual({ stage: null });
    expect(edit('a ana não quer mensagem', ['optOut', 'on']).cards[0]?.after).toContain('voltar');
    expect(edit('a ana não quer mensagem', ['optOut', 'on'], now).cards).toEqual([]);
  });

  it('a feature that is off is said, not tried', () => {
    const off = { ...state, features: EMPTY_ACCOUNT.features };
    const { cards, notes } = edit('etiqueta mensal na ana', ['tagAdd', 'mensal'], off);
    expect(cards).toEqual([]);
    expect(notes[0]).toContain('está desligado');
  });
});

describe('packages of a client from the chat (H-286)', () => {
  it('the registered package fills the sessions and the price', () => {
    const [card] = ask('a ana comprou o bem-estar e pagou', {
      kind: 'client_package',
      serviceName: 'bem-estar',
      enabled: true,
    }).cards;
    expect(card?.after).toContain('Bem-estar · 5 sessões');
    expect(card?.request).toEqual({
      method: 'POST',
      url: `${URL}/packages`,
      payload: {
        name: 'Bem-estar',
        sessions: 5,
        priceCents: 80_000,
        purchasedOn: state.today,
        paid: true,
      },
    });
  });

  it('a price or a count the owner did not say is asked for', () => {
    const raw = { kind: 'client_package', serviceName: 'Avulso', sessions: 4 } as const;
    expect(ask('a ana comprou o avulso', { ...raw, priceCents: 40_000 }).cards).toEqual([]);
    const said = 'a ana comprou o avulso de 4 sessões por 400';
    expect(ask(said, { ...raw, priceCents: 40_000 }).cards).toHaveLength(1);
    expect(ask(said, { ...raw, priceCents: 40_000 }).cards[0]?.after).toContain('ainda não pago');
  });

  it('uses the oldest package with a session left and gives back to the newest used', () => {
    const [used] = ask('a ana usou uma', { kind: 'client_session', enabled: true }).cards;
    expect(used).toMatchObject({ before: '9 de 10 usadas', after: '10 de 10 usadas' });
    expect(used?.request?.url).toBe(`${URL}/packages/${OLD}/adjust`);
    const none = { ...state, clients: [{ ...ana, packages: [] }] };
    const { notes } = ask('a ana usou uma', { kind: 'client_session', enabled: true }, none);
    expect(notes[0]).toContain('não tem pacote');
  });
});
