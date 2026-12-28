import { describe, expect, it } from 'vitest';
import { changeLink } from './change-screen.ts';
import { describeChange } from './describe.ts';
import { BLANK_CHANGE, BLANK_CLIENT, EMPTY_ACCOUNT } from './fixture.ts';
import type { Raw } from './model.ts';
import { requestFor } from './requests.ts';
import type { ConfigState } from './state.ts';
import { talkChanges } from './talk-changes.ts';
import { talkLook } from './talk-look.ts';
import { lookSchema, withLookBlanks } from './visit-look.ts';

const id = (block: string, last: number) => `${block}-1111-4111-8111-11111111111${String(last)}`;
const person = (last: number) => id('22222222', last);
const talk = (last: number) => id('33333333', last);
const charge = (last: number) => id('44444444', last);
const SERVICE = id('55555555', 1);
const NAMES = ['Ana Fictícia', 'Carlos Exemplo', 'Bia Modelo'];

const conversation = (last: number, more: Partial<ConfigState['conversations'][number]>) => ({
  id: talk(last),
  contactId: person(last),
  withYou: false,
  personal: false,
  waiting: false,
  urgent: false,
  since: '2027-01-04T13:00:00.000Z',
  ...more,
});
const owed = (last: number, amountCents: number, status = 'pending') => ({
  id: charge(last),
  contactId: person(1),
  amountCents,
  description: 'Sessão',
  dueDate: '2027-01-08',
  status,
});
const state: ConfigState = {
  ...EMPTY_ACCOUNT,
  paymentsReady: true,
  services: [
    {
      id: SERVICE,
      name: 'Sessão',
      durationMinutes: 40,
      priceCents: 20_000,
      visibleToPatient: true,
    },
  ],
  clients: NAMES.map((name, index) => ({
    ...BLANK_CLIENT,
    id: person(index),
    name,
    phone: `+551190000111${String(index)}`,
    packages: index === 0 ? [{ id: id('66666666', 1), name: 'Dez', sessions: 10, used: 4 }] : [],
  })),
  conversations: [
    conversation(1, { withYou: true, waiting: true, urgent: true }),
    conversation(0, {}),
    conversation(2, { withYou: true, personal: true }),
  ],
  charges: [owed(1, 20_000), owed(2, 9_000, 'overdue'), owed(3, 5_000, 'paid')],
};

type Asked = Partial<Raw> & Pick<Raw, 'kind'>;
const ask = (text: string, raw: Asked, now = state) => {
  const { changes, notes, links } = talkChanges([{ ...BLANK_CHANGE, ...raw }], {
    text,
    state: now,
  });
  return {
    notes,
    links,
    cards: changes.map((change) => ({
      ...describeChange(change, now),
      request: requestFor(change, now),
      link: changeLink(change, now).to,
    })),
  };
};

describe('conversations from the chat (H-289)', () => {
  it('a reply shows the exact text, to whom, and that the conversation comes to the owner', () => {
    const value = 'Pode vir às 15h.';
    const { cards } = ask('fala pra ana que pode vir às 15h', {
      kind: 'talk_reply',
      clients: ['ana'],
      value,
    });
    expect(cards).toEqual([
      {
        title: 'Mandar no WhatsApp para Ana Fictícia (final 1110)',
        before: expect.stringContaining('passa para você') as string,
        after: value,
        request: {
          method: 'POST',
          url: `/api/conversations/${talk(0)}/messages`,
          payload: { text: value },
        },
        link: `/conversas/${talk(0)}`,
      },
    ]);
  });

  it('a time the owner did not say is never sent', () => {
    const raw: Asked = { kind: 'talk_reply', clients: ['ana'], value: 'Pode vir às 16h.' };
    const { cards, notes } = ask('fala pra ana que pode vir às 15h', raw);
    expect(cards).toEqual([]);
    expect(notes[0]).toContain('O que eu escrevo');
  });

  it('the same reply asked twice goes out once', () => {
    const raw = { ...BLANK_CHANGE, kind: 'talk_reply' as const, clients: ['ana'], value: 'Oi!' };
    expect(talkChanges([raw, raw], { text: 'diga oi pra ana', state }).changes).toHaveLength(1);
  });

  it('takes over, marks personal, and says when nothing changes', () => {
    const [mine] = ask('eu falo com a ana', { kind: 'talk_take', clients: ['ana'] }).cards;
    expect(mine?.request?.payload).toEqual({ to: 'human', personal: false });
    const raw: Asked = { kind: 'talk_take', clients: ['carlos'], enabled: true };
    expect(ask('o carlos é meu irmão', raw).cards[0]?.after).toContain('contato pessoal');
    const again = ask('eu falo com o carlos', { kind: 'talk_take', clients: ['carlos'] });
    expect(again.notes[0]).toContain('já está com você');
  });

  it('gives back one, or all but the personal ones', () => {
    const all = ask('devolve todas', { kind: 'talk_return' }).cards;
    expect(all.map(({ request }) => request?.url)).toEqual([
      `/api/conversations/${talk(1)}/control`,
    ]);
    const ana = ask('devolve a ana', { kind: 'talk_return', clients: ['ana'] });
    expect(ana.notes[0]).toContain('já está atendendo');
  });
});

describe('charges from the chat (H-289)', () => {
  it('uses the amount said or the registered price, never another', () => {
    const base: Asked = { kind: 'charge_add', clients: ['ana'] };
    const said = ask('cobra 150 da ana', { ...base, priceCents: 15_000, toDay: '2027-01-08' });
    expect(said.cards[0]?.after).toBe('R$ 150,00 · Atendimento · vence sexta, 08/01/2027');
    const registered = ask('cobra uma sessão da ana', { ...base, serviceId: SERVICE });
    expect(registered.cards[0]?.after).toContain('R$ 200,00 · Sessão');
    const invented = ask('cobra a ana', { ...base, priceCents: 30_000 });
    expect(invented.cards).toEqual([]);
    expect(invented.notes[0]).toContain('Qual o valor');
  });

  it('without an approved account, opens the screen', () => {
    const raw: Asked = { kind: 'charge_add', clients: ['ana'], priceCents: 15_000 };
    const { cards, links } = ask('cobra 150 da ana', raw, { ...state, paymentsReady: false });
    expect(cards).toEqual([]);
    expect(links[0]?.to).toContain('recebimentos');
  });

  it('cancels the one meant; with two open and no amount, asks which', () => {
    const raw: Asked = { kind: 'charge_cancel', clients: ['carlos'] };
    expect(ask('cancela a cobrança do carlos', raw).notes[0]).toContain('mais de uma');
    const [one] = ask('cancela a de 90 do carlos', { ...raw, priceCents: 9_000 }).cards;
    expect(one?.request?.url).toBe(`/api/payments/charges/${charge(2)}`);
    expect(ask('cancela a da ana', { ...raw, clients: ['ana'] }).notes[0]).toContain('não tem');
  });
});

describe('what the chat shows (H-289)', () => {
  const ctx = { state, text: 'ana e carlos' };
  it('who waits, who owes and how many sessions are left', () => {
    const [waiting] = talkLook('waiting', null, ctx).lists;
    expect(waiting?.lines).toEqual([
      'Carlos Exemplo (final 1111) · URGENTE, desde segunda, 04/01/2027 às 10:00',
    ]);
    const [open, paid] = talkLook('charges', null, ctx).lists;
    expect(open?.lines).toHaveLength(2);
    expect(open?.lines[1]).toContain('ATRASADA');
    expect(paid?.lines).toHaveLength(1);
    const [left] = talkLook('packages', 'ana', ctx).lists;
    expect(left?.lines).toEqual(['Ana Fictícia (final 1110) · Dez: restam 6 de 10']);
  });

  it('reads a look with blanks, and the question written in the wrong field', () => {
    const read = (raw: unknown) => lookSchema.parse(withLookBlanks(raw));
    expect(read(undefined)).toBeNull();
    expect(read({ at: 'waiting', fromDay: null })).toMatchObject({ at: 'waiting', who: null });
    expect(read({ at: 'price_no_booking' })).toMatchObject({
      at: 'results',
      question: 'price_no_booking',
    });
  });

  it('opens the conversation of who was named', () => {
    expect(talkLook('talk', 'carlos', ctx).links[0]?.to).toBe(`/conversas/${talk(1)}`);
    expect(talkLook('talk', 'zeca', ctx).notes).toHaveLength(1);
  });
});
