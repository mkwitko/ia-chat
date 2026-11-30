import { getCollection } from 'astro:content';
import { FAQS } from '../../lib/faq.ts';
import { HELP_CATEGORIES } from '../../lib/help-categories.ts';
import { buildSearchIndex, FAQ_CATEGORY, FAQ_HREF, type HelpEntry } from '../../lib/help-search.ts';

export async function GET() {
  const articles = await getCollection('help');
  const help = articles.map(({ id, body, data }): HelpEntry => ({
    id,
    title: data.title,
    summary: data.summary,
    category: HELP_CATEGORIES[data.category],
    body: body ?? '',
  }));
  const faq = FAQS.map((item, i): HelpEntry => ({
    id: `faq-${String(i)}`,
    title: item.question,
    summary: item.answer,
    category: FAQ_CATEGORY,
    body: '',
    href: FAQ_HREF,
  }));
  return Response.json(buildSearchIndex([...help, ...faq]));
}
