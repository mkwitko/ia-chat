import {
  POPULAR_ARTICLE_IDS,
  resultsMessage,
  searchHelp,
  snippetFor,
  type SearchItem,
} from '../lib/help-search.ts';

const form = document.querySelector<HTMLElement>('[data-help-search]');
const input = form?.querySelector('input');
const list = form?.querySelector('ul');
const status = form?.querySelector('[data-status]');
/** "Mais lidos": names the list when a search finds nothing and shows popular articles instead. */
const listLabel = form?.querySelector<HTMLElement>('[data-list-label]');
const LABELLED_BY = 'aria-labelledby';
/** The category lists: hidden while a search is on, so they never read as results. */
const browse = document.querySelectorAll<HTMLElement>('[data-help-browse]');
const ARTICLE_BASE = '/ajuda/';
const LOAD_FAILED = 'A busca não carregou. Use as categorias abaixo.';

let index: SearchItem[] | null = null;

async function load(): Promise<SearchItem[]> {
  index ??= (await (await fetch(`${ARTICLE_BASE}busca.json`)).json()) as SearchItem[];
  return index;
}

function resultItem(item: SearchItem, query = ''): HTMLLIElement {
  const li = document.createElement('li');
  const link = document.createElement('a');
  link.href = item.href ?? `${ARTICLE_BASE}${item.id}`;
  link.textContent = item.title;
  const small = document.createElement('span');
  small.className = 'summary muted small';
  small.textContent = query ? snippetFor(item, query) : item.category;
  li.append(link, small);
  return li;
}

/** Nothing found: the popular articles; the contact e-mail stays in the page's "Não achou?". */
function fallbackItems(items: SearchItem[]): HTMLLIElement[] {
  const popular = POPULAR_ARTICLE_IDS.flatMap((id) => items.filter((item) => item.id === id));
  return popular.map((item) => resultItem(item));
}

function labelFallback(on: boolean): void {
  if (listLabel) listLabel.hidden = !on;
  if (on && listLabel) list?.setAttribute(LABELLED_BY, listLabel.id);
  else list?.removeAttribute(LABELLED_BY);
}

function render(items: SearchItem[], query: string) {
  for (const part of browse) part.hidden = Boolean(query.trim());
  labelFallback(false);
  if (!query.trim()) {
    list?.replaceChildren();
    if (status) status.textContent = '';
    return;
  }
  const results = searchHelp(items, query);
  labelFallback(results.length === 0);
  list?.replaceChildren(
    ...(results.length > 0 ? results.map((item) => resultItem(item, query)) : fallbackItems(items)),
  );
  if (status) status.textContent = resultsMessage(results.length);
}

input?.addEventListener('input', () => {
  load().then(
    (items) => {
      render(items, input.value);
    },
    () => {
      if (status) status.textContent = LOAD_FAILED;
    },
  );
});
