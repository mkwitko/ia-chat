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

/** Plain text from Markdown: drops link targets and formatting marks, and the space a dropped
 * mark leaves before punctuation ("**forte**." reads "forte."). */
export function stripMarkdown(markdown: string): string {
  return markdown
    .replaceAll(/\]\([^)]*\)/g, '')
    .replaceAll('[', ' ')
    .replaceAll(/[#*|>`_-]+/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/ ([.,;:!?)])/g, '$1')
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

function synonymsOf(term: string): string[] {
  const group = SYNONYM_GROUPS.find((words) => words.some((word) => term.startsWith(word)));
  return group ? group.filter((word) => word !== term) : [];
}

/** The word itself counts in all fields; a synonym only in the title, and with less weight. */
function termPoints(fields: Fields, term: string): number {
  const literal =
    (fields.title.includes(term) ? TITLE_WEIGHT : 0) +
    (fields.summary.includes(term) ? SUMMARY_WEIGHT : 0) +
    (fields.text.includes(term) ? BODY_WEIGHT : 0);
  const synonym = synonymsOf(term).map((word) => (fields.title.includes(word) ? 1 : 0));
  return Math.max(literal, ...synonym);
}

/** Points per query word: 0 means that word (or a synonym) does not match the item. */
function termScores(item: SearchItem, terms: readonly string[]): number[] {
  const fields = {
    title: normalize(item.title),
    summary: normalize(item.summary),
    text: normalize(item.text),
  };
  return terms.map((term) => termPoints(fields, term));
}

const sum = (points: readonly number[]) => points.reduce((total, value) => total + value, 0);

/**
 * Items matching the query, best first. When some items match every word, only those count (so
 * "whatsapp caiu" skips an article that only mentions WhatsApp); otherwise any word matches, and
 * stray one-word body hits are dropped.
 */
export function searchHelp(index: readonly SearchItem[], query: string): SearchItem[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  const scored = index.map((item) => ({ item, points: termScores(item, terms) }));
  const everyWord = scored.filter(({ points }) => points.every((value) => value > 0));
  const minimum = terms.length > 1 ? MIN_SCORE_MULTI_WORD : BODY_WEIGHT;
  const pool =
    everyWord.length > 0 ? everyWord : scored.filter(({ points }) => sum(points) >= minimum);
  return pool
    .toSorted((a, b) => sum(b.points) - sum(a.points))
    .slice(0, MAX_RESULTS)
    .map(({ item }) => item);
}

const SNIPPET_BEFORE = 30;
const SNIPPET_LENGTH = 120;
const ELLIPSIS = '…';

function queryTerms(query: string): string[] {
  return normalize(query)
    .split(/\s+/)
    .filter((term) => term.length >= MIN_TERM_LENGTH);
}

/** A short passage of the article around the first query word; the summary when the body has none. */
export function snippetFor(item: SearchItem, query: string): string {
  const normalized = normalize(item.text);
  const hits = queryTerms(query)
    .flatMap((term) => [term, ...synonymsOf(term)])
    .map((word) => normalized.indexOf(word))
    .filter((position) => position >= 0);
  if (hits.length === 0 || item.text.length !== normalized.length) return item.summary;
  const { text } = item;
  const start = wordStart(text, Math.max(0, Math.min(...hits) - SNIPPET_BEFORE));
  const end = wordEnd(text, start + SNIPPET_LENGTH);
  const cut = text.slice(start, end).trim();
  return `${start > 0 ? ELLIPSIS : ''}${cut}${end < text.length ? ELLIPSIS : ''}`;
}

/** Moves a cut forward to the next word start, so a snippet never opens mid-word. */
function wordStart(text: string, at: number): number {
  if (at === 0) return 0;
  const space = text.indexOf(' ', at - 1);
  return space < 0 ? at : space + 1;
}

/** Moves a cut back to the last space, so a snippet never ends mid-word. */
function wordEnd(text: string, at: number): number {
  if (at >= text.length) return text.length;
  const space = text.lastIndexOf(' ', at);
  return space > 0 ? space : at;
}

const ONE_RESULT = '1 artigo encontrado.';
export const NO_RESULTS = 'Nenhum artigo encontrado. Veja os mais lidos ou escreva para a gente.';

/** Read by the search box's status region. */
export function resultsMessage(count: number): string {
  if (count === 0) return NO_RESULTS;
  return count === 1 ? ONE_RESULT : `${String(count)} artigos encontrados.`;
}

/** "Mais lidos": on top of the help index, and shown when a search finds nothing. */
export const POPULAR_ARTICLE_IDS = [
  'passo-whatsapp',
  'aviso-whatsapp-desconectado',
  'conversa-o-que-e',
  'custo-na-meta',
];
