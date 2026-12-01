import { faltas } from './faltas.ts';
import { foraDoHorario } from './fora-do-horario.ts';
import { quiropraxia } from './quiropraxia.ts';
import { sinal } from './sinal.ts';
import type { SeoPage } from './types.ts';

export { PageGroup, type SeoPage } from './types.ts';

export const SEO_PAGES = [
  quiropraxia,
  foraDoHorario,
  faltas,
  sinal,
] as const satisfies readonly SeoPage[];

export const seoPath = (page: SeoPage) => `/${page.group}/${page.slug}`;
