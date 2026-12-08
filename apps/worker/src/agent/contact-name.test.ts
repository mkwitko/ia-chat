import { describe, expect, it } from 'vitest';
import { selfIdentified, shouldAskName, type Spoken } from './contact-name.ts';

// H-118 (lab run 08/12/2026, C): a name the person never wrote was saved, and agendar ran
// before anyone asked the name. H-122 (review item 8): a name said for someone else, an
// unanswered name question or no text at all is no proof either.

const patient = (...texts: string[]): Spoken[] => texts.map((text) => ({ patient: true, text }));
const reply = (text: string): Spoken => ({ patient: false, text });

describe('the name is the person’s own (H-118, H-122)', () => {
  it('accepts a name the person gave as their own, accents and case aside', () => {
    expect(selfIdentified('Márcia', patient('meu nome é Marcia, não, Márcia com acento'))).toBe(
      true,
    );
    expect(
      selfIdentified('Lourdes Maria da Silva', patient('Me chamo Lourdes Maria da Silva')),
    ).toBe(true);
    expect(selfIdentified('Gabriela', patient('oi, aqui é a Gabriela'))).toBe(true);
    expect(selfIdentified('Rafa', patient('pode me chamar de Rafa'))).toBe(true);
  });

  it('accepts the answer to the name question', () => {
    const asked = [reply('Qual é seu nome completo?')];
    expect(selfIdentified('Matheus Silva', [...asked, ...patient('matheus', 'silva')])).toBe(true);
    expect(selfIdentified('João', [...asked, ...patient('João é só')])).toBe(true);
  });

  it('accepts the full name alone in a sentence, as in "pode ser. Carlos Teste"', () => {
    expect(selfIdentified('Carlos Teste', patient('pode ser. Carlos Teste'))).toBe(true);
    expect(selfIdentified('Carlos', patient('pode ser. Carlos'))).toBe(false);
    expect(selfIdentified('Ana Souza', patient('a consulta da Ana Souza foi ontem'))).toBe(false);
  });

  it('refuses a name said for someone else (review: "minha mãe Ana")', () => {
    expect(selfIdentified('Ana', patient('quero marcar para mim, minha mãe Ana já foi aí'))).toBe(
      false,
    );
    expect(selfIdentified('Ana', patient('sou a mãe da Ana'))).toBe(false);
    expect(selfIdentified('Ana Clara', patient('meu nome é Ana, minha filha é Clara'))).toBe(false);
  });

  it('refuses a name the person did not write, and an empty conversation', () => {
    expect(selfIdentified('Paulo', patient('prefiro de tarde'))).toBe(false);
    expect(selfIdentified('Paulo', [])).toBe(false);
  });

  it('an unanswered name question is no proof (review: model invents "João Silva")', () => {
    const messages = [reply('Qual seu nome?'), ...patient('pode ser às 16h')];
    expect(shouldAskName('João Silva', { known: false, messages })).toBe(true);
  });

  it('asks the name before booking unless it is on file or the person gave it', () => {
    const messages = [...patient('pode fechar as 16h'), reply('Tenho às 15h ou 16h.')];
    expect(shouldAskName('Gabriela', { known: false, messages })).toBe(true);
    expect(shouldAskName('Gabriela', { known: true, messages })).toBe(false);
    const told = [...messages, ...patient('sou a Gabriela')];
    expect(shouldAskName('Gabriela', { known: false, messages: told })).toBe(false);
  });
});
