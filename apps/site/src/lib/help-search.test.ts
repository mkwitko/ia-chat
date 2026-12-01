import { describe, expect, it } from 'vitest';
import {
  buildSearchIndex,
  resultsMessage,
  searchHelp,
  snippetFor,
  stripMarkdown,
} from './help-search.ts';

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
    expect(stripMarkdown('Veja o **teto**. Use [o painel](/x), _depois_ ; salve!')).toBe(
      'Veja o teto. Use o painel, depois; salve!',
    );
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

  it('keeps only items matching every word when there are some', () => {
    const more = buildSearchIndex([
      {
        id: 'passo-simulador',
        title: 'Passo 7: simulador e mensagem de teste',
        summary: 'Converse com o assistente sem WhatsApp e sem cartão.',
        category: 'Começar',
        body: 'O simulador deixa você conversar com o assistente.',
      },
      {
        id: 'aviso-whatsapp-desconectado',
        title: 'Aviso: WhatsApp desconectado',
        summary: 'O aviso de que o número saiu do ar e o que fazer.',
        category: 'Avisos',
        body: 'Toque em Reconectar.',
      },
    ]);
    expect(searchHelp(more, 'whatsapp caiu').map((i) => i.id)).toEqual([
      'aviso-whatsapp-desconectado',
    ]);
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
    expect(searchHelp(more, 'robô')).toEqual([]);
    expect(
      searchHelp(
        buildSearchIndex([
          { id: 'a', title: 'Tela do assistente', summary: '', category: '', body: '' },
        ]),
        'robô',
      ),
    ).toHaveLength(1);
  });

  it('writes the result count for the status region', () => {
    expect(resultsMessage(1)).toBe('1 artigo encontrado.');
    expect(resultsMessage(3)).toBe('3 artigos encontrados.');
    expect(resultsMessage(0)).toContain('Nenhum artigo');
  });

  it('ranks the item that says the word over items that only share a synonym', () => {
    const faq = buildSearchIndex([
      {
        id: 'passo-x',
        title: 'A tela Assistente',
        summary: 'Quando o assistente atende.',
        category: 'Começar',
        body: 'O assistente usa estes horários.',
      },
      {
        id: 'passo-y',
        title: 'Passo 4: endereço',
        summary: 'Onde fica.',
        category: 'Começar',
        body: 'O assistente informa o endereço.',
      },
      {
        id: 'faq-0',
        title: 'O paciente fala com um robô?',
        summary: 'Com o assistente do consultório.',
        category: 'Perguntas',
        body: '',
      },
    ]);
    expect(searchHelp(faq, 'robo').map((i) => i.id)).toEqual(['faq-0', 'passo-x']);
  });

  it('shows a short passage around the match, or the summary when the body has none', () => {
    const [item] = index;
    expect(item && snippetFor(item, 'aprovar')).toContain('aprovar antes de enviar');
    expect(item && snippetFor(item, 'ativacao')).toBe(item?.summary);
  });

  it('cuts snippets at word boundaries', () => {
    const words = Array.from({ length: 60 }, (_, i) => `palavra${String(i)}`).join(' ');
    const [item] = buildSearchIndex([
      { id: 'x', title: 'T', summary: 'S', category: 'c', body: `${words} alvo ${words}` },
    ]);
    const snippet = item ? snippetFor(item, 'alvo') : '';
    const inner = snippet.slice(1, -1).split(' ');
    expect(inner.every((word) => /^(alvo|palavra\d+)$/.test(word))).toBe(true);
  });
});
