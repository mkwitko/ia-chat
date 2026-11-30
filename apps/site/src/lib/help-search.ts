// Static help-center search: the index is built at build time (pages/ajuda/busca.json.ts) and
// filtered in the browser. No third-party service.

export interface HelpEntry {
  id: string;
  title: string;
  summary: string;
  category: string;
  body: string;
  /** Where the result links to; defaults to the article page. */
  href?: string;
}

export interface SearchItem {
  id: string;
  title: string;
  summary: string;
  category: string;
  text: string;
  href?: string;
}

/** The landing's FAQ is searchable too; its results link to that section. */
export const FAQ_CATEGORY = 'Perguntas';
export const FAQ_HREF = '/#perguntas';
const MAX_RESULTS = 8;
const TITLE_WEIGHT = 3;
const SUMMARY_WEIGHT = 2;
const BODY_WEIGHT = 1;
/** With several words, a lone body hit is noise: an item needs at least a summary-level match. */
const MIN_SCORE_MULTI_WORD = SUMMARY_WEIGHT;

/** Lowercase without accents, so "configuracao" finds "configuração". */
export function normalize(value: string): string {
  return value.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();
}

/** Plain text from Markdown: drops link targets and formatting marks. */
export function stripMarkdown(markdown: string): string {
  return markdown
    .replaceAll(/\]\([^)]*\)/g, '')
    .replaceAll('[', ' ')
    .replaceAll(/[#*|>`_-]+/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

export function buildSearchIndex(entries: readonly HelpEntry[]): SearchItem[] {
  return entries.map(({ id, title, summary, category, body, href }) => ({
    id,
    title,
    summary,
    category,
    text: stripMarkdown(body),
    ...(href ? { href } : {}),
  }));
}

interface Fields {
  title: string;
  summary: string;
  text: string;
}

const MIN_TERM_LENGTH = 3;

/** Words people use for the same thing; a query word matches any word of its group. */
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['caiu', 'desconect', 'fora do ar'],
  ['robo', 'assistente'],
  ['cancelar', 'parar', 'desligar', 'pausar'],
  ['preco', 'valor', 'custo', 'cobran'],
];

function alternatives(term: string): string[] {
  const group = SYNONYM_GROUPS.find((words) => words.some((word) => term.startsWith(word)));
  return group ? [term, ...group] : [term];
}

function termPoints(fields: Fields, term: string): number {
  return Math.max(
    ...alternatives(term).map(
      (word) =>
        (fields.title.includes(word) ? TITLE_WEIGHT : 0) +
        (fields.summary.includes(word) ? SUMMARY_WEIGHT : 0) +
        (fields.text.includes(word) ? BODY_WEIGHT : 0),
    ),
  );
}

/** Sum over the query words: an item matching more words ranks higher. 0 means no match. */
function score(item: SearchItem, terms: readonly string[]): number {
  const fields = {
    title: normalize(item.title),
    summary: normalize(item.summary),
    text: normalize(item.text),
  };
  return terms.reduce((sum, term) => sum + termPoints(fields, term), 0);
}

/** Items matching the query (more words and the title first); stray one-word body hits are dropped. */
export function searchHelp(index: readonly SearchItem[], query: string): SearchItem[] {
  const terms = normalize(query)
    .split(/\s+/)
    .filter((term) => term.length >= MIN_TERM_LENGTH);
  if (terms.length === 0) return [];
  return index
    .map((item) => ({ item, points: score(item, terms) }))
    .filter(({ points }) => points >= (terms.length > 1 ? MIN_SCORE_MULTI_WORD : BODY_WEIGHT))
    .sort((a, b) => b.points - a.points)
    .slice(0, MAX_RESULTS)
    .map(({ item }) => item);
}

const ONE_RESULT = '1 artigo encontrado.';
export const NO_RESULTS = 'Nenhum artigo encontrado. Veja os mais lidos ou escreva para a gente.';

/** Read by the search box's status region. */
export function resultsMessage(count: number): string {
  if (count === 0) return NO_RESULTS;
  return count === 1 ? ONE_RESULT : `${String(count)} artigos encontrados.`;
}

/** Shown when a search finds nothing. */
export const POPULAR_ARTICLE_IDS = ['passo-whatsapp', 'conversa-o-que-e', 'custo-na-meta'];
