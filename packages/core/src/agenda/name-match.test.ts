import { describe, expect, it } from 'vitest';
import { namesClient, suggestContact, words } from './name-match.ts';

describe('H-222: an event title that names the client', () => {
  it('ignores accents, case and the rest of the title', () => {
    expect(words('Consulta JOÃO 19h')).toEqual(['consulta', 'joao', 'h']);
    expect(namesClient('pedro 19h', { name: 'Pedro Silva', firstNameShared: false })).toBe(true);
    expect(namesClient('Sessão - Pedro', { name: 'Pedro Silva', firstNameShared: false })).toBe(
      true,
    );
  });

  it('needs the last name when another client shares the first name', () => {
    const shared = { name: 'Pedro Silva', firstNameShared: true };
    expect(namesClient('pedro 19h', shared)).toBe(false);
    expect(namesClient('Pedro Silva', shared)).toBe(true);
  });

  it('never matches part of a word or a too short name', () => {
    expect(namesClient('Pedrosa', { name: 'Pedro', firstNameShared: false })).toBe(false);
    expect(namesClient('Al 19h', { name: 'Al', firstNameShared: false })).toBe(false);
    expect(namesClient('Reunião', { name: 'Pedro', firstNameShared: false })).toBe(false);
  });
});

describe('H-224: the contact an event title suggests', () => {
  const pedro = { id: 'p1', name: 'Pedro Silva' };
  const ana = { id: 'a1', name: 'Ana Souza' };

  it('suggests the one contact the title names', () => {
    expect(suggestContact('pedro 19h', [pedro, ana])).toEqual(pedro);
  });

  it('suggests nobody when no one or several match', () => {
    expect(suggestContact('Reunião', [pedro, ana])).toBeNull();
    const other = { id: 'p2', name: 'Pedro Lima' };
    expect(suggestContact('pedro 19h', [pedro, other])).toBeNull();
    expect(suggestContact('Pedro Lima', [pedro, other])).toEqual(other);
  });
});
