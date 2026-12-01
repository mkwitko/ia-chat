import { getCollection } from 'astro:content';
import { FOOTER_LEGAL_PAGES } from './legal-pages.ts';
import { SEO_PAGES, seoPath } from './seo-pages/index.ts';

const PAGE_FILE = /^\.\/(.*?)(\/index)?\.astro$/;
const DYNAMIC_SEGMENT = '[';
const HELP_PREFIX = '/ajuda';
const ROOT_FILE = 'index';

/** Pages that are plain files in src/pages ("/", "/precos", "/ajuda", ...). */
function staticPaths(): string[] {
  return Object.keys(import.meta.glob('../pages/**/*.astro'))
    .map((file) => file.replace('../pages', '.'))
    .filter((file) => !file.includes(DYNAMIC_SEGMENT))
    .map((file) => PAGE_FILE.exec(file)?.[1] ?? '')
    .map((path) => (path === ROOT_FILE ? '' : path))
    .map((path) => `/${path}`);
}

/** Every public page path (the sitemap). */
export async function publicPaths(): Promise<string[]> {
  const help = await getCollection('help');
  return [
    ...staticPaths(),
    ...SEO_PAGES.map(seoPath),
    ...FOOTER_LEGAL_PAGES.map((page) => `/${page.slug}`),
    ...help.map((article) => `${HELP_PREFIX}/${article.id}`),
  ].sort((a, b) => a.localeCompare(b));
}
