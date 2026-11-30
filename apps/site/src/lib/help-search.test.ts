import { describe, expect, it } from 'vitest';
import { buildSearchIndex, resultsMessage, searchHelp, stripMarkdown } from './help-search.ts';

const index = buildSearchIndex([
  {
    id: 'passo-ativacao',
    title: 'Passo 8: ativação',
    summary: 'O que acontece quando você ativa o assistente.',
    category: 'Começar',
    body: 'Ao ativar, o assistente começa em **"aprovar antes de enviar"**.',
  },
  {
    id: 'aviso-franquia-80',
    title: 'Aviso: você usou 80% das conversas',
    summary: 'O que significa o aviso.',
    category: 'Avisos do painel',
    body: 'Defina um [teto de excedente](/ajuda/teto-de-excedente) para controlar o gasto.',
  },
]);

describe('help search', () => {
  it('strips markdown marks and link targets', () => {
    expect(stripMarkdown('## Oi\n[teto](/ajuda/x) **forte**')).toBe('Oi teto forte');
  });

  it('ignores accents and case', () => {
    expect(searchHelp(index, 'ATIVACAO').map((i) => i.id)).toEqual(['passo-ativacao']);
  });

  it('finds words in the body, not in link targets', () => {
    expect(searchHelp(index, 'excedente').map((i) => i.id)).toEqual(['aviso-franquia-80']);
    expect(searchHelp(index, 'ajuda')).toEqual([]);
  });

  it('matches any word and ranks items with more matching words first', () => {
    expect(searchHelp(index, 'ativacao aviso')).toHaveLength(2);
    expect(searchHelp(index, 'ativar assistente excedente')[0]?.id).toBe('passo-ativacao');
    expect(searchHelp(index, '  ')).toEqual([]);
  });

  it('drops a lone body hit when the query has several words', () => {
    expect(searchHelp(index, 'ativacao excedente').map((i) => i.id)).toEqual(['passo-ativacao']);
  });

  it('indexes FAQ items with their own link', () => {
    const faq = buildSearchIndex([
      {
        id: 'faq-0',
        title: 'Quem paga a Meta?',
        summary: 'Você.',
        category: 'Perguntas',
        body: '',
        href: '/#perguntas',
      },
    ]);
    expect(searchHelp(faq, 'meta')[0]?.href).toBe('/#perguntas');
  });

  it('understands synonyms', () => {
    const more = buildSearchIndex([
      {
        id: 'aviso-desconectado',
        title: 'WhatsApp desconectado',
        summary: 'O número saiu do ar.',
        category: 'Avisos',
        body: 'Reconecte.',
      },
    ]);
    expect(searchHelp(more, 'caiu').map((i) => i.id)).toEqual(['aviso-desconectado']);
    expect(searchHelp(index, 'robô').map((i) => i.id)).toEqual(['passo-ativacao']);
  });

  it('writes the result count for the status region', () => {
    expect(resultsMessage(1)).toBe('1 artigo encontrado.');
    expect(resultsMessage(3)).toBe('3 artigos encontrados.');
    expect(resultsMessage(0)).toContain('Nenhum artigo');
  });
});
