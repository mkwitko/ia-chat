import { describe, expect, it } from 'vitest';
import { MAX_CLIENTS } from './change.ts';
import { clientChanges } from './client-changes.ts';
import { BLANK_CHANGE, BLANK_CLIENT, EMPTY_ACCOUNT } from './fixture.ts';
import type { ClientRef } from './state.ts';

const client = (id: string, name: string | null, more: Partial<ClientRef> = {}): ClientRef => ({
  id,
  name,
  phone: null,
  ...BLANK_CLIENT,
  ...more,
});
const CLIENTS = [
  client('ana', 'Ana Fictícia', { phone: '+5511900001111' }),
  client('joao', 'João Exemplo'),
  client('maria-1', 'Maria Modelo', { phone: '+5511900002222' }),
  client('maria-2', 'Maria Teste', { phone: '+5511900003333' }),
  client('marked', 'Pedro Marcado', { returning: true }),
];
interface Asked {
  enabled?: boolean;
  list?: ClientRef[];
}
const mark = (text: string, clients: string[], { enabled = true, list = CLIENTS }: Asked = {}) =>
  clientChanges([{ ...BLANK_CHANGE, kind: 'client_mark', clients, enabled }], {
    text,
    state: { ...EMPTY_ACCOUNT, clients: list },
  });
const ids = (result: ReturnType<typeof clientChanges>) =>
  result.changes.map((one) => one.contactId);

describe('marking who is already a client (H-284)', () => {
  it('finds several at once, accents and case aside', () => {
    const result = mark('ana e joao já são clientes', ['Ana', 'João']);
    expect(ids(result)).toEqual(['ana', 'joao']);
    expect(result.notes).toEqual([]);
  });

  it('a name two people have is a question, never a guess', () => {
    const result = mark('a maria já é cliente', ['Maria']);
    expect(ids(result)).toEqual([]);
    expect(result.notes[0]).toContain('Maria Modelo (final 2222), Maria Teste (final 3333)');
  });

  it('the surname or the end of the phone settles it', () => {
    expect(ids(mark('a maria teste', ['Maria Teste']))).toEqual(['maria-2']);
    expect(ids(mark('a maria final 2222', ['Maria 2222']))).toEqual(['maria-1']);
    expect(ids(mark('a do 3333', ['3333']))).toEqual(['maria-2']);
  });

  it.each(['+55 11 90000-1111', '(11) 90000-1111', '011900001111', '90000-1111', '11 0000-1111'])(
    'the phone number finds the client: %s',
    (number) => {
      expect(ids(mark(`o ${number} já é cliente`, [number]))).toEqual(['ana']);
    },
  );

  it('another area code or too few digits is nobody; a client without a name is found', () => {
    expect(ids(mark('(21) 90000-1111', ['(21) 90000-1111']))).toEqual([]);
    expect(ids(mark('final 111', ['111']))).toEqual([]);
    const list = [client('nameless', null, { phone: '+5511900004444' })];
    expect(ids(mark('11 90000-4444', ['11 90000-4444'], { list }))).toEqual(['nameless']);
  });

  it('the exact name wins over a longer one', () => {
    const list = [client('short', 'Ana'), client('long', 'Ana Fictícia')];
    expect(ids(mark('a ana', ['Ana'], { list }))).toEqual(['short']);
  });

  it('says who was not found and keeps the others', () => {
    const result = mark('ana e carlos', ['Ana', 'Carlos']);
    expect(ids(result)).toEqual(['ana']);
    expect(result.notes).toEqual([
      expect.stringContaining('Não achei na sua lista de clientes: Carlos'),
    ]);
  });

  it('a name the owner did not write marks nobody', () => {
    expect(ids(mark('marca meus clientes antigos', ['Ana']))).toEqual([]);
  });

  it('takes the mark away, and does not repeat what is already so', () => {
    expect(mark('pedro não é cliente', ['Pedro'], { enabled: false }).changes).toEqual([
      { kind: 'client_mark', contactId: 'marked', returning: false },
    ]);
    const again = mark('pedro é cliente', ['Pedro']);
    expect(again.changes).toEqual([]);
    expect(again.notes[0]).toContain('já está assim');
  });

  it('stops at the most a card takes and says so', () => {
    const many = Array.from({ length: MAX_CLIENTS + 1 }, (_, at) =>
      client(
        String(at),
        `Cliente ${String.fromCodePoint(97 + (at % 26)).repeat(3 + Math.floor(at / 26))}`,
      ),
    );
    const names = many.map(({ name }) => name ?? '');
    const result = mark(names.join(', '), names, { list: many });
    expect(result.changes).toHaveLength(MAX_CLIENTS);
    expect(result.notes[0]).toContain('Preparei os primeiros');
  });
});
