import { describe, expect, it } from 'vitest';
import { namesClient, words } from './calendar-match.ts';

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
